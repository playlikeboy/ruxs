# RUXs Moderator Panel: Implementation Plan

Status: design only, nothing was edited. Based on the repo at `/home/kunalkashyap8024/sop/products/ruxs` (HEAD `6546728`).

Assumptions to confirm before building:
- Migrations 0027 (class payments/payouts) and 0028 (export indexes) are not in the working tree yet. This plan takes 0029 and must be rebased on them.
- The in-progress admin work (admin management in Settings, admin order/booking/household powers, server-side CSV exports, analytics pages) lands first. Everything it adds stays `requireAdmin` and is automatically out of reach for moderators under this design.
- Hexclave session/MFA features were not checked. Read https://skill.hexclave.com before touching auth, as `AGENTS.md` requires.

## 0. Decisions in one page

| Decision | Choice | Why |
|---|---|---|
| Admin role | Unrestricted superuser: every capability, plus team management, approvals, refunds, payouts, settings, credentials, exports | Owner instruction |
| Where moderators live | New table `platform_staff`, not new columns on `platform_admins` | `isUserAdmin()` backs about 80 `requireAdmin()` calls, the admin support access in `requireVendorAccess()`, and the admin branch in `updateTicketStatus`. A moderator row in `platform_admins` would be an admin everywhere unless every one of those is changed. A separate table fails closed. |
| Guard | `requireModerator(capability)` in `src/lib/auth/session.ts`; admins pass it for every capability | One guard for the moderator surface; `requireAdmin` is untouched |
| Actions | New narrow modules under `src/features/moderator/`, calling shared core functions. Existing admin actions are not widened. | The moderator surface is an allow-list. A new admin action is admin-only by default. |
| UI | Separate thin pages under `/moderator`, reusing presentational components. No `capability` prop threaded through admin pages. | Admin pages embed destructive controls (danger zone, credentials panel, export button); one missed conditional leaks one. |
| Risky changes | Maker-checker queue `staff_change_requests`: moderator proposes, admin approves | Covers price, go-live, vetting, publish |
| Audit | New insert-only `staff_audit_log`, written in the same transaction as the change | `store_audit_log` covers only the store and has no before/after, IP or reason |

### Admin versus moderator

| | Admin (`/admin`, `/seller-portal`) | Moderator (`/moderator`) |
|---|---|---|
| Source | `platform_admins` | `platform_staff`, status `active`, not expired |
| Capabilities | All, always | Only those granted, within scopes |
| Money (prices, commission, payouts, refunds, invoices) | Yes | Never; price changes by proposal only |
| Vendor lifecycle (create, suspend, delete, credentials) | Yes | Never; go-live by proposal only |
| Team and settings | Yes | Never |
| PII | Full, with export | Masked; single reveal with a logged reason; no export |
| Merchant panel support access | Yes (`viaAdmin`) | Never |
| Expiry | None | Optional `expires_at`; instant suspend/revoke |

## 1. Roles and permissions model

### 1.1 Source of truth: `src/core/staff/` (pure, fully tested)

- `capabilities.ts`: the `CAPABILITIES` tuple, `Capability` type, label and description per capability, `ROLE_TEMPLATES`, and `can(access, capability)`.
- `policy.ts`: `ACTION_POLICY`, a map from action key to `{ capability, mode: "direct" | "approval" }`, and `ADMIN_ONLY_ACTIONS`, the hard-coded never list.
- `scopes.ts`: `StaffScopes = { vendorTypes?: VendorType[]; cities?: string[] }` and `inScope(scopes, { vendorType, city })`. Empty means all.
- `access.ts`: `staffAccessState(row, now)` returning `active | suspended | revoked | expired | invited`.
- `pii.ts`: `maskPhone`, `maskEmail`, `maskAddress`, `maskName`.
- `limits.ts`: per-action daily caps.
- `change-requests.ts`: request kinds, payload schemas, and which fields each kind may touch.

### 1.2 Capabilities

| Capability | Direct | By proposal |
|---|---|---|
| `support.tickets` | Status, household-visible resolution, internal notes, priority, assign to self | — |
| `store.orders.fulfil` | `placed → packed`, `packed → out_for_delivery`, courier and tracking number | — |
| `store.catalog.edit` | Create products as inactive drafts; edit copy and photos of inactive products | Copy/photo edits to live products, price/MRP change, publish |
| `store.reviews.moderate` | Hide or publish store product reviews, with reason | — |
| `reviews.moderate` | Hide a vendor review, with reason (unhide stays admin) | — |
| `content.banners` | Create and edit inactive slides | Publish, or edit a live slide |
| `vendors.applications.review` | `new → contacted`, triage notes | Recommend approve or reject |
| `vendors.listing.propose` | — | Copy/photo edits to a vendor listing, go-live (`pending → active`) |
| `kids.providers.vet` | Vetting notes, checklist | Recommend pass or flag |
| `households.view` | Read-only masked list and detail | — |
| `orders.view` | Read-only masked marketplace orders and bookings | — |
| `pii.reveal` | Reveal one phone, email or address with a reason | — |

Templates (starting sets, editable per person): Support agent, Store operations, Catalogue and content editor, Onboarding assistant, Kids vetting assistant.

### 1.3 Guard composition

Add to `src/lib/auth/session.ts`:

```ts
export const requireModerator = cache(async (capability: Capability | "any") => { ... })
// returns { user, role: "admin" | "moderator", staffId: string | null, capabilities, scopes }
```

Order of checks:
1. No user: redirect to `/moderator/sign-in`.
2. `isUserAdmin(user)`: return role `admin` with all capabilities and no scope limits.
3. Load the `platform_staff` row by `user_id`, or by verified lower-cased email (same rule as `isUserAdmin`). On first verified sign-in bind `user_id` and set status `active`.
4. `staffAccessState` is not `active`: `notFound()`.
5. `can()` fails: `notFound()`.

Rules:
- `requireAdmin` and `isUserAdmin` do not change. Moderators therefore get a 404 on `/admin`, `/seller-portal` and merchant-panel support access with no further work.
- The row is read on every request (per-request `cache()` only). Suspend, revoke and expiry take effect on the next request, with no session dependency.
- Scope checks are separate from the capability check: each moderator query adds the scope filter, and each moderator action re-checks `inScope` on the loaded entity.

## 2. "Less destructive" rules

### 2.1 Never (admin only, listed in `ADMIN_ONLY_ACTIONS`)

| Area | Existing actions that stay `requireAdmin` |
|---|---|
| Vendor lifecycle | `adminCreateVendor`, `adminUpdateVendor`, `adminSetVendorStatus`, `adminBulkSetVendorStatus`, `adminDeleteVendor`, `adminBulkDeleteVendors`, `adminToggleAcceptingOrders` |
| Credentials | `adminGenerateCredentials`, `adminSetLoginId` |
| Money | `adminMarkPayoutPaid`, `adminRejectPayout`, `adminRecordPayout`, `adminRefundShopOrder`, `adminRefundBooking`, `markAdminInvoicePaid`, `regenerateAdminInvoice`, `refundStoreOrder`, `refundStoreReturn`, `saveStoreCoupon`, `deleteStoreCoupon` |
| Settings | `adminSaveCategory`, `adminSaveLocality`, `adminSaveDiscoveryRadius`, `saveStoreSettings`, `saveStoreShippingZone`, `deleteStoreShippingZone`, `saveStorePartner`, `deleteStorePartner` |
| Team | `adminAddAdmin`, `adminRemoveAdmin`, all new `/admin/team` actions, all approvals |
| Bulk and export | `exportStoreProductsCsv`, `exportStoreOrdersCsv`, `importStoreProducts`, `bulkUpdateStoreStock`, `bulkForwardStoreOrders`, the new server-side CSV exports |
| Destructive store operations | `archiveStoreProduct`, `deleteBannerAction`, `deleteStoreCollection`, order cancel, `delivered`, `returned`, `updateStoreReturn` |
| Impersonation | Admin support access in `requireVendorAccess` |

Notes:
- Order cancel restocks and can create a refund due, so it stays admin. `delivered` is also kept admin for now: check in `src/features/store/settle.ts` whether it settles COD before ever opening it.
- Partner forwarding (`forwardStoreOrder`) exposes internal partner data. Keep it admin in v1.

### 2.2 Needs admin approval (maker-checker)

Kinds in `staff_change_requests`:
- `store.product.price` (price, MRP)
- `store.product.publish` and `store.product.content` (live product copy/photos)
- `banner.publish`
- `vendor.go_live` and `vendor.listing.content`
- `application.recommend` (approve or reject)
- `kids.provider.vet` (pass or flag)

Mechanics:
- The moderator action validates the payload with the kind's zod schema, stores `payload`, a `before` snapshot and the target's `updated_at` as `base_version`.
- Approval runs in one transaction: `UPDATE ... SET status='approved' WHERE id=$1 AND status='pending' RETURNING` (idempotent), re-validates the payload, re-checks that the target has not changed since `base_version` (else mark `stale`), then calls the same core function the admin action uses.
- Approving `application.recommend` only pre-fills the admin's own approve flow. Vendor creation and credentials are still done by the admin.
- One open request per (kind, entity) per moderator, enforced by a partial unique index.

### 2.3 Direct

Ticket replies and status, order progression to packed and shipped with tracking, draft catalogue and banner work, application triage notes, review hide with reason.

Code change needed in core: add a `"moderator"` case to `StoreActor` in `src/core/store.ts` (`canTransitionStoreOrder`), allowing only `placed → packed` and `packed → out_for_delivery`. The rule then holds even if a caller passes the wrong status.

## 3. Data protection

- **Masking on the server.** Moderator queries (`src/features/moderator/queries.ts`) return masked values. Raw phone, email and address never reach the browser. Applies to `support_tickets.user_phone/user_email`, `vendor_applications.phone/email`, `consumers`, `customers`, store order shipping blocks, `vendors.phone`. `vendors.upi_vpa`, `login_id` and `commission_bps` are never selected at all.
- **Reveal.** `revealContact({ entity, id, field, reason })` needs `pii.reveal`, a reason of at least 10 characters, and an in-scope entity. It writes an audit row before returning the value. Default cap: 20 reveals per day.
- **No bulk access.** No export actions, no `ExportButton`, page size capped at 25, search needs at least 3 characters, no search on full phone or email patterns.
- **Rate limits.** Count rows in `staff_audit_log` per staff member per window, the same pattern `raiseTicket` uses. No KV binding exists in `wrangler.jsonc`, so do not design around one.
- **Session and device hygiene.** Verified email only; `user_id` bound on first sign-in so a recycled email cannot inherit access. Require MFA or passkey for staff if Hexclave supports it (verify). Record `last_seen_at`, IP and user agent; show them on `/admin/team`. Hexclave session revocation on suspend is a bonus, not the control: the per-request row check is.
- **DPDP for contractors.** RUXs is the data fiduciary and the freelancer a processor: sign a contract with confidentiality, purpose limits and a breach-reporting duty before granting access; record its date in `platform_staff.agreement_signed_at` and block activation without it. Grant minimum capabilities, set an expiry, review access monthly. Children's data (`kids_children`, consents) is not exposed to any moderator capability in v1. This is engineering guidance, not legal advice; have a lawyer review the contract and privacy notice.

## 4. Audit

`writeStaffAudit(tx, entry)` in `src/features/staff/audit.ts`:
- Fields: actor user id, staff id, role, action, capability, entity, entity id, `before`, `after`, reason, IP (`cf-connecting-ip` via `await headers()`), user agent.
- Strict by default for moderator actions: written in the same transaction, so no change exists without its record. This differs on purpose from `writeStoreAudit`, which swallows failures.
- Also written for admin team management and approvals.
- Store actions keep writing `store_audit_log` as today.

Admin views:
- `/admin/team/activity`: filters for person, action, entity, date, "reveals only"; before/after diff.
- Per-person activity tab on `/admin/team/[id]`.

Daily digest: a step in `src/app/api/cron/tick/route.ts` at about 21:00 IST emails admins per-moderator counts, PII reveals with reasons, denied attempts and pending approvals older than 24 hours. Idempotency: an audit row `digest.sent` with `entity_id` = the date and a partial unique index.

Open question: IP and user agent are personal data. Decide a retention period before adding an update-blocking trigger.

## 5. Schema: migration `0029_platform_staff.sql`

Additive and re-runnable. No existing row changes. Follow the style of `0026_money_integrity_checks.sql`.

```sql
CREATE TABLE IF NOT EXISTS platform_staff (
  id text PRIMARY KEY,
  email text NOT NULL,
  user_id text UNIQUE,
  name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'moderator',
  capabilities text[] NOT NULL DEFAULT '{}',
  scopes jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'invited',
  expires_at timestamptz,
  agreement_signed_at timestamptz,
  invited_by text NOT NULL,
  suspended_by text, suspended_at timestamptz, suspend_reason text,
  last_seen_at timestamptz, last_seen_ip text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_staff_role_check CHECK (role IN ('moderator')),
  CONSTRAINT platform_staff_status_check CHECK (status IN ('invited','active','suspended','revoked'))
);
CREATE UNIQUE INDEX IF NOT EXISTS platform_staff_email_idx ON platform_staff (lower(email));

CREATE TABLE IF NOT EXISTS staff_change_requests (
  id text PRIMARY KEY,
  kind text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  payload jsonb NOT NULL,
  before jsonb NOT NULL DEFAULT '{}',
  base_version timestamptz,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  requested_by_staff_id text NOT NULL REFERENCES platform_staff(id) ON DELETE RESTRICT,
  requested_by_user_id text NOT NULL,
  reviewed_by_user_id text, review_note text, reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_change_requests_status_check
    CHECK (status IN ('pending','approved','rejected','withdrawn','stale'))
);
CREATE INDEX IF NOT EXISTS staff_change_requests_status_idx ON staff_change_requests (status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS staff_change_requests_open_idx
  ON staff_change_requests (kind, entity, entity_id, requested_by_staff_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS staff_audit_log (
  id text PRIMARY KEY,
  actor_user_id text NOT NULL,
  actor_staff_id text,
  actor_role text NOT NULL,
  action text NOT NULL,
  capability text,
  entity text NOT NULL,
  entity_id text,
  before jsonb NOT NULL DEFAULT '{}',
  after jsonb NOT NULL DEFAULT '{}',
  reason text,
  ip text, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_audit_log_actor_idx ON staff_audit_log (actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS staff_audit_log_entity_idx ON staff_audit_log (entity, entity_id, created_at);
CREATE INDEX IF NOT EXISTS staff_audit_log_action_idx ON staff_audit_log (action, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS staff_audit_log_digest_idx ON staff_audit_log (entity_id) WHERE action = 'digest.sent';

ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS assigned_staff_id text;
CREATE INDEX IF NOT EXISTS support_tickets_assigned_idx ON support_tickets (assigned_staff_id, status);
```

Also:
- Capabilities are `text[]` validated in the app against `CAPABILITIES` (unknown strings are ignored, so removing a capability in code never breaks a row).
- `ON DELETE RESTRICT` plus "revoke, never delete" keeps the trail intact.
- Drizzle: new `src/db/schema/staff.ts`, export from `src/db/schema/index.ts`, add `assignedStaffId` to `src/db/schema/support.ts`.
- Journal: add the `0029_platform_staff` entry to `src/db/migrations/meta/_journal.json` with a `when` above 0028's. `scripts/apply-sql-migrations.ts` keys on `when`, so it must be unique.
- Apply: `bun --env-file=.env scripts/apply-sql-migrations.ts 0029_platform_staff`.
- Add `0029` to the test-database migration step in `.github/workflows/ci.yml` if migrations are listed there.

## 6. Routes and UI

Read `PRODUCT.md` and `DESIGN.md` first; this is an Operate surface, mobile-first at 360px.

Moderator, new route group `src/app/(moderator)/moderator/`:
- `layout.tsx`: `AuthProvider`, noindex metadata (copy `src/app/(admin)/admin/layout.tsx`).
- `sign-in/page.tsx`: copy of `src/app/(seller)/seller-portal/sign-in/page.tsx`. A signed-in user without access sees "doesn't have access" and a sign-out button.
- `(panel)/layout.tsx`: `requireModerator("any")`, nav built from granted capabilities, a persistent "Moderator" badge and expiry date.
- `(panel)/page.tsx`: "My queue" with tickets assigned to me, unassigned open tickets, store orders to pack or ship, applications to triage, reviews awaiting moderation, my pending and returned proposals.
- `(panel)/tickets`, `store-orders`, `catalog`, `banners`, `applications`, `reviews`, `kids`, `households`, `requests`. Each page calls `requireModerator("<capability>")` itself; a missing capability is a 404, not a hidden link.

Admin, under `src/app/(admin)/admin/(console)/`:
- `team/page.tsx`: list with status, capabilities, expiry, last seen.
- `team/new` and `team/[id]`: invite by email, pick a template, toggle capabilities, scopes (vendor types, cities), expiry, agreement date, suspend, revoke, activity tab.
- `team/activity/page.tsx`: audit log.
- `approvals/page.tsx`: inbox with before/after diff, approve or reject with a note. Add a badge in `AdminConsoleLayout` and entries in `src/features/admin/components/admin-tabs.tsx`.
- Coordinate with the in-progress "manage admins in Settings" work: admins stay in Settings, moderators live in Team, linked both ways.

Reuse recommendation: thin moderator pages. Reuse leaf components that have no destructive controls (status pills, order line lists, `seller-ui.tsx`, `admin-pagination.tsx`, `admin-dialog.tsx`). Where an existing component mixes safe and destructive controls (`order-controls.tsx`, `product-form.tsx`, `vendor-status-controls.tsx`), split out the presentational part and compose it twice, instead of adding a `capability` prop.

## 7. Enforcement

Server:
- Every export in `src/features/moderator/actions.ts` starts with `requireModerator("<literal>")`, then zod, then the scope check, then the rate limit, then the shared core function and `writeStaffAudit` in one transaction.
- Extract shared logic that is inline today so both surfaces call the same code: banner save (`src/features/banners/actions.ts`), application update (`src/features/applications/actions.ts`), review hide (`src/features/reviews/actions.ts`), ticket update (`src/features/support/actions.ts`), product save (`src/features/store/actions.ts`).
- `vendorId` for any moderator action comes from the loaded entity, never from the form (hard line 3 in `AGENTS.md`).

Static test, extend `tests/static/server-actions.test.ts`:
1. Add `requireModerator` to `GUARD`.
2. In `src/features/moderator/**`: every export calls `requireModerator` with a string literal found in `CAPABILITIES`; the file does not import `requireAdmin`; every mutating export calls `writeStaffAudit`.
3. Files under `src/app/(moderator)/**` import actions and queries only from `@/features/moderator/*` and `@/features/staff/*`.
4. Every `page.tsx` and `(panel)/layout.tsx` under `(moderator)` except `sign-in` calls `requireModerator`.
5. No action named in `ADMIN_ONLY_ACTIONS` contains `requireModerator(`.

Core tests (`src/core/staff/*.test.ts`): full role by capability matrix, expiry and status edge cases, scope matching, masking, templates use only known capabilities, moderator order transitions.

Integration tests, new `tests/integration/moderator.test.ts`:
- Access resolution against the test database: invited, active, suspended, revoked, expired, wrong email, unverified email, admin.
- Forbidden actions: with Hexclave mocked to a moderator, call each action in the never list with a valid fixture and assert a 404 and an unchanged row.
- Change requests: propose, approve, double-approve (idempotent), stale, reject.
- Audit: every moderator action leaves exactly one row.

Caveats:
- Many existing actions parse input before the guard, so a garbage call returns `Invalid input` without proving the guard. Forbidden-action tests need valid fixtures.
- Existing integration suites call core functions with `scriptDb`, not server actions. Calling actions in tests needs `mock.module` for `@/lib/auth/hexclave`, `@/db` and `next/cache`. Spike this first; if it is brittle, split each guard into a testable `resolveStaffAccess(db, user)` and keep the action-level proof in Playwright.

## 8. Rollout

| Phase | Scope | Main files | Size |
|---|---|---|---|
| 0. Foundation | Core model, migration, guard, audit helper, static test | `src/core/staff/*`, `src/db/schema/staff.ts`, `src/db/migrations/0029_platform_staff.sql`, `src/lib/auth/session.ts`, `src/features/staff/audit.ts`, `tests/static/server-actions.test.ts` | M, about 2 to 3 days |
| 1. Admin team | Invite, capabilities, scopes, expiry, suspend, revoke, activity log | `src/features/staff/{actions,queries,schemas}.ts`, `src/app/(admin)/admin/(console)/team/**`, `admin-tabs.tsx` | M, 2 to 3 days |
| 2. Panel shell and support | Sign-in, layout, My queue, tickets, masking, reveal | `src/app/(moderator)/**`, `src/features/moderator/{actions,queries}.ts`, `src/features/support/*` | M, 3 days |
| 3. Store operations | Orders to packed and shipped, draft catalogue, store reviews | `src/core/store.ts`, `src/features/store/settle.ts`, moderator pages | M, 3 days |
| 4. Maker-checker | Change requests, approvals inbox, banners, price, publish | `src/features/staff/change-requests.ts`, `src/app/(admin)/admin/(console)/approvals/**` | L, 4 to 5 days |
| 5. Onboarding and kids | Applications triage, vendor proposals, vetting recommendations, households view | moderator pages, `src/features/applications/*`, `src/features/kids/*` | M, 3 days |
| 6. Hardening | Digest, rate limits, Playwright moderator spec, runbook `docs/MODERATOR_RUNBOOK.md` | `src/app/api/cron/tick/route.ts`, `e2e/` | S to M, 2 days |

Each phase: `bun run typecheck`, `bun run lint`, `bun test`, then a manual pass at 360px. Do not claim a browser review unless one ran.

Pilot with one freelancer:
1. Ship phases 0 to 2. Sign the contractor agreement.
2. Invite with the Support agent template only, `pii.reveal` off, expiry in 14 days.
3. First week: owner reads the daily digest and the activity log each evening.
4. Test revoke once on purpose: suspend mid-session and confirm the next click returns 404.
5. Week 2: add `store.orders.fulfil`. Week 3: catalogue drafts with approvals.
6. Exit criteria: no denied-attempt spikes, median approval wait under 4 hours, no reveal without a sensible reason.

---

# Suggestions for the owner

Ordered by impact against effort within each group. Sizes: S under 2 days, M up to a week, L more than a week.

## Do first

| # | Suggestion | Why | Size |
|---|---|---|---|
| 1 | Pick one wedge: one city, one or two categories (for example kids classes plus the store), and hide the rest | Nine vendor types and four surfaces spread a small team thin; density wins local marketplaces | S to build, hard to decide |
| 2 | Error alerting (Sentry or Workers logs to email/Slack) on server actions, cron and the Razorpay webhook | Failures are only `console.error` today; money bugs would go unseen | S |
| 3 | Audit log for admin actions too | `adminUpdateVendor`, `adminSetVendorStatus`, `adminDeleteVendor` and payout actions write no audit row; reuse `staff_audit_log` | S |
| 4 | Guardian consent and DPDP flow: verifiable parental consent, purpose notice, data deletion request, retention schedule | Children's data is the highest legal risk in the product; `kids_safety_consents` exists but the full flow needs review | M |
| 5 | Product analytics events (view, add to bag, checkout start, order placed, booking made, repeat) | No funnel means no way to judge the wedge | M |
| 6 | Preview deployments per pull request and e2e tests for the money paths | `e2e/` holds one spec; checkout and subscription changes ship without a browser check | M |

## Next

| # | Suggestion | Why | Size |
|---|---|---|---|
| 7 | COD risk controls: per-household COD limit, phone confirmation for first orders, block after refused deliveries | `cod_enabled` and `cod_max_paise` exist but nothing tracks refusals | M |
| 8 | GST invoicing: sequential invoice numbers, HSN/SAC, tax breakdown, downloadable PDF | Store products carry `gst_bps` already; proper invoices are needed for business buyers and compliance | M |
| 9 | Re-enable WhatsApp notifications for order and delivery updates | WhatsApp is paused; it is the channel households and vendors read | M |
| 10 | Reviews from verified orders and bookings only, with a "verified" mark | Trust is the product for kids services | S |
| 11 | Logged-out browsable store and provider pages with structured data | The store sits under `/app`; public pages bring search traffic | M |
| 12 | Move media from ImgBB to R2 with the existing `IMAGES` binding | A free third-party host holds verification certificates and product photos; that is a privacy and availability risk | M |
| 13 | Runbooks: failed payment, stuck order, refund, vendor offboarding, data breach | Freelancers need written steps; the owner must not be the only manual | S |

## Bigger bets

| # | Suggestion | Why | Size |
|---|---|---|---|
| 14 | Provider self-serve onboarding with a vetting workflow (documents, checklist, status the provider can see) | Supply growth is capped by the owner creating every vendor by hand | L |
| 15 | Referral loop: household invites household, credit after the first delivered order | Cheapest acquisition for a neighbourhood product | M |
| 16 | SLA dashboard for freelancers: first response time, resolution time, orders packed on time, approval rejection rate | Makes contractor quality visible; builds on `staff_audit_log` | M |
| 17 | Freelancer incentive and payment tracking: tasks completed, rate card, monthly statement | Avoids spreadsheet disputes; data already in the audit log | M |
| 18 | Two admin tiers (owner and admin) once there is more than one admin | Today any admin can remove another; only "keep at least one" protects the owner | S |
| 19 | Staff MFA or passkeys for admins and moderators | A single stolen password currently gives full payout and credential powers | S to M, depends on Hexclave |
| 20 | Vendor-facing weekly summary (orders, earnings, reviews) by email or WhatsApp | Retains supply and reduces support tickets | M |

### Critical Files for Implementation
- /home/kunalkashyap8024/sop/products/ruxs/src/lib/auth/session.ts
- /home/kunalkashyap8024/sop/products/ruxs/tests/static/server-actions.test.ts
- /home/kunalkashyap8024/sop/products/ruxs/src/core/store.ts
- /home/kunalkashyap8024/sop/products/ruxs/src/features/store/actions.ts
- /home/kunalkashyap8024/sop/products/ruxs/src/features/support/actions.ts
