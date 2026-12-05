# Class payments, earnings and payouts

The lasting spec for money and status tracking on **bookable services**: kids classes
(`kids_service_bookings`), workshops (`kids_workshop_enrollments`), holiday passes and adult
sessions with trainers, physiotherapists and mehndi artists (`bookings`). It covers the whole
path: the household pays, the provider earns, RUXs pays the provider out, and all three can
see where things stand.

Schema: migration `0027_class_payments_payouts`. Rules: `src/core/session-lifecycle.ts`,
`src/core/session-money.ts`, `src/core/provider-ledger.ts`. Writes:
`src/features/bookings/session-service.ts` (every status and money transition, for all three
kinds), `src/features/payouts/session-ledger.ts`, `src/features/payouts/batches.ts`. The server
actions in `src/features/bookings/actions.ts`, `src/features/kids/actions.ts` and
`src/features/payouts/actions.ts` only check auth, validate input and call those.
Tests: `src/core/session-*.test.ts`, `src/core/provider-ledger.test.ts`,
`tests/integration/class-money.test.ts`.

Out of scope and unchanged: RUXs Store (`store_orders`), marketplace order checkout
(`shop_orders`) and the tiffin / water / milk household ledger (`ledger_entries`).

---

## 1. What existed before 0027

### State machines

| Thing | Stored status | Who moved it |
| --- | --- | --- |
| Adult session (`bookings.status`) | `held` → `confirmed` → `done` \| `no_show` \| `cancelled` | Pay-at-session bookings start `confirmed`. Online bookings start `held` for 15 minutes and become `confirmed` when Razorpay settles. Provider closes them. |
| Kids session (`booking_status`) | `held` (a request) → `confirmed` → `completed` \| `cancelled` | Provider accepts or declines; provider marks done. |
| Workshop seat (`status`) | `confirmed` → `cancelled` (`pending`, `waitlisted` allowed but never written) | Guardian only. |
| Payment (`payment_status`) | `unpaid` → `paid` → `refund_due` → `refunded` (+ `pass_redeemed` for kids) | Razorpay settle, "done" on a cash session, cancel, admin refund. |
| Payout (`vendor_payouts.status`) | `requested` → `paid` \| `rejected` | Owner requests the whole balance; admin marks paid with a reference. |

### Where money was recorded

- `payments`: one row per Razorpay order (`shop_order`, `dues`, `booking`). Adult sessions only.
- Provider balance: **computed on every read** from `payments` joined to the order or booking
  status, minus `commission_bps` of the settled total, minus `vendor_payouts`.
- Kids sessions and workshops: pay at the session only. No `payments` row, no commission, nothing on any ledger.
- Passes: purchase is closed (no checkout yet); redemption only moves credits.

### Gaps and bugs found

| # | Gap | Effect |
| --- | --- | --- |
| G1 | The balance was a projection with no stored entries. Commission was `current commission_bps × all settled money ever`. | Changing a provider's commission re-priced every past session. No audit trail of what was earned when. |
| G2 | No hold period. A session marked done was withdrawable the same second. | A dispute or refund after payout had nothing to claw back from. |
| G3 | A refund could only happen on a cancelled booking. A completed-then-disputed session had no path, and nothing reversed the provider's earning. | Refund after payout silently became RUXs' loss. |
| G4 | No payout batch, no period, no approval step, no per-payout statement, no failed or reversed state. `adminMarkPayoutPaid` did not check the balance was still there. | No reconciliation; a transfer that bounced could not be recorded. |
| G5 | Pay-at-session sessions carried no commission at all, and "done" silently flipped them to `paid` whether or not cash was collected. | No receivable; cash state was a guess. |
| G6 | Kids sessions had no `no_show`; who cancelled was only free text in `cancel_reason`. | Declined, cancelled by parent and cancelled by provider looked the same to all three parties. |
| G7 | Workshop seats never advanced past `confirmed`: no attendance, no earning, no close. | Workshops could never be reconciled. |
| G8 | Statuses that never advance: an expired kids request stayed `held` forever; a `confirmed` session the provider forgot to close stayed `confirmed` forever and its online money stayed "pending" forever. | Stuck money and stuck slots. |
| G9 | No timestamps for confirm, close or cancel (only `updated_at`). | No timeline to show anyone. |
| G10 | Late cancellation: adult sessions could not be cancelled at all inside the cutoff (the slot stayed blocked); kids sessions could, with no refund. Two rules for the same thing. | Inconsistent. |
| G11 | A late Razorpay payment on an expired hold and a household cancel were handled, but refund amount was never stored. | Partial refunds impossible. |
| G12 | `/app/bookings` crashed (React #441, `RangeError: Invalid time value`) whenever a session fell on today or tomorrow: `dayLabelIST(date, "")` called `addDaysIST("")`. | Fixed in `core/time.ts` + page. |

---

## 2. Options considered

**A. Keep the computed balance and bolt on more columns.** Smallest change. Rejected: G1–G4 are
all symptoms of having no stored money events. A hold period, a refund after payout and a
statement all need an entry with a date and an amount that never changes.

**B. One provider ledger for every rupee (orders, bills, sessions).** The cleanest end state.
Rejected for now: it rewrites how order and bill collections settle, which other work depends on
and which this change must not touch.

**C. (Chosen) An insert-only provider ledger for sessions, adjustments and payouts, next to the
unchanged computed stream for order and bill collections.** Sessions and classes get real
entries with idempotency keys, a hold date and reversing entries. Payouts are ledger debits, so
money can only leave once. Order and bill collections keep their existing computed rule and are
added to the balance as one number. Moving them onto the ledger later is additive (see §11).

---

## 3. Booking lifecycle

One vocabulary for all three parties. `core/session-lifecycle.ts` maps the stored columns to a
**session state**; nothing new is stored except `no_show` for kids, `cancelled_by`, three
timestamps and workshop `attendance`.

| Session state | Adult `bookings` | Kids `kids_service_bookings` | Workshop seat |
| --- | --- | --- | --- |
| `requested` | – (adult sessions confirm at once) | `held`, start in the future | `pending` (not written yet) |
| `awaiting_payment` | `held`, hold not expired | – (checkout deferred, §11) | – |
| `expired` | `held`, hold expired | `held`, start passed | – |
| `upcoming` | `confirmed`, start in the future | same | `confirmed`, workshop not started |
| `needs_closing` | `confirmed`, start passed | same | `confirmed`, started, attendance not marked |
| `attended` | `done` | `completed` | `attendance = attended` |
| `no_show` | `no_show` | `no_show` | `attendance = absent` |
| `declined` | – | `cancelled`, by provider, never confirmed | – |
| `cancelled` + who | `cancelled` + `cancelled_by` (`household`, `provider`, `admin`, `system`) | same | same |

### Transitions

All times are instants compared in UTC; "cutoff" and "start" are the session's own start time.
Workshop day boundaries are IST midnights (`istDateTime(startDate, "00:00")`).

| Action | From | Who | Guard | Money effect |
| --- | --- | --- | --- | --- |
| `accept` | `requested` | provider (owner, staff) | before start | none |
| `decline` | `requested` | provider | before start | prepaid: full refund due |
| `pay` | `awaiting_payment` | household (Razorpay) | hold not expired | `payments` row paid; nothing earned yet |
| `cancel` | `requested`, `awaiting_payment`, `upcoming` | household | before start | before the cutoff: prepaid is refunded in full. Inside the cutoff: the late-cancel charge applies (§5) |
| `cancel` | `upcoming` | provider | before start | prepaid: full refund due, never a charge |
| `cancel` | any open state | admin | – | prepaid: full refund due |
| `mark_attended` | `needs_closing` | provider, admin | start passed | prepaid: earning + commission posted. Pay at session: marked collected or still due |
| `mark_no_show` | `needs_closing` | provider, admin | start passed | prepaid: no-show charge applies (§5). Pay at session: nothing |
| `collect_cash` | `attended`, pay at session, not collected | provider | – | `collected_at` set; commission receivable posted if the policy is on |
| `expire` | `expired` | system (cron) | hold or start passed | none; a late payment becomes a refund due |
| `auto_complete` | `needs_closing`, prepaid only | system (cron) | `auto-complete hours` after the end | same as `mark_attended` |
| `refund_after_close` | `attended`, `no_show` | admin | prepaid, not already refunded | refund due + reversing entries (§5) |

`rescheduled` is not a stored state. Moving a session is "cancel before the cutoff, book the new
slot"; a first-class move that keeps the payment is deferred (§11).

Before a household cancels, the page says what will happen: "Free to cancel until …", or the
charge and refund amounts once the cutoff has passed (`cancelPreview` in
`src/core/session-money.ts`, the same function the cancel itself uses).

Every transition is a guarded `UPDATE … WHERE status = <the status we read>`, so a double tap or
two actors racing can only win once. Earning entries are keyed by the session id, so replays and
races cannot post twice.

### Workshops

`enrolled` (`confirmed`) → `attended` \| `absent`, marked once per seat from the workshop's start
date onward. Capacity is enforced under an advisory lock at enrolment (existing). A waitlist is
allowed by the status check but not built (§11). Attendance is one mark per seat, not per
session day (§11).

---

## 4. Payment lifecycle

The stored `payment_status` (`unpaid`, `paid`, `refund_due`, `refunded`, `pass_redeemed`) stays a
guarded column; kids rows gain `payment_mode`. The status shown to people is a projection
(`paymentView()` in `core/session-lifecycle.ts`):

| Shown as | When | Household wording |
| --- | --- | --- |
| `awaiting_payment` | online, unpaid, hold still running | "Pay to confirm" |
| `failed` | online, unpaid, hold ran out or the last attempt failed | "Payment not completed" |
| `paid_online` | online, paid | "Paid online" |
| `pass_redeemed` | a pass credit paid for it | "Paid with a pass" |
| `pay_at_session` | pay at session, not collected, session still on or attended | "Pay at the session" / "Payment due" |
| `collected_at_session` | pay at session, collected | "Paid at the session" |
| `nothing_due` | pay at session, session cancelled or missed | "Nothing to pay" |
| `refund_due` | a refund is owed (`refund_paise`) | "Refund on its way" |
| `refunded` | refund sent | "Refunded" |

Rules:

- `refund_paise` is the exact amount owed or returned (0 otherwise). A partial refund keeps
  `payment_status = refund_due` until admin sends it.
- "Prepaid" means RUXs holds the money: `payment_mode = online` and `payment_status = paid`.
  A redeemed pass credit (`pass_redeemed`) is **not** prepaid: pass checkout is not built, RUXs
  never collected that money, so a pass session posts nothing to the provider ledger.
- The provider ledger is the source of truth for what the provider is owed. `payment_status` is
  the source of truth for what the household has paid. Neither is derived from the other.

---

## 5. Earnings, commission and refunds

Revenue is recognised **when the session is delivered, never when it is booked**.

All amounts are integer paise. Commission is `floor(charged × commission_bps / 10000)`, rounded
down so a provider is never charged a fraction extra. `commission_bps` is the provider's rate
**at the moment of recognition** and is stored on the entry (`rate_bps`), so later rate changes
never re-price history. The RUXs fee always comes out of the provider's share; households never
pay a convenience fee. A separate payment-gateway pass-through exists as a setting
(`session_payment_fee_bps`, default 0 = RUXs absorbs it).

| Case | Household | Provider ledger entries |
| --- | --- | --- |
| Prepaid, attended | charged in full | `earning` +price, `commission` −fee, both on hold until `closed_at + hold days` |
| Prepaid, no-show | charged `no_show_charge_bps` of the price; the rest is a refund due | `earning` +charge, `commission` −fee(charge) |
| Prepaid, household cancels before the cutoff | full refund due | none |
| Prepaid, household cancels inside the cutoff | charged `late_cancel_charge_bps`; the rest refunded | `earning` +charge, `commission` −fee(charge), if the charge is above zero |
| Prepaid, provider declines or cancels, or admin cancels | full refund due | none |
| Pay at session, attended, cash collected | paid the provider directly | none by default. With `session_cash_commission` on: `commission` −fee, **no earning** (the provider already holds the cash). This is the receivable |
| Pay at session, no-show or cancelled | nothing | none |
| Refund after completion (dispute) | refund due for the amount admin sets | `earning_reversal` −(refunded share), `commission_reversal` +(its commission). If the session was already paid out the balance goes negative and is netted from the next payout |
| Admin correction | – | `adjustment` ± with a note. Never an edit |

A commission receivable or a reversal can push a balance below zero. A negative balance is
**carried forward**: no payout is created until later earnings bring it back above the minimum.
RUXs does not auto-debit providers.

GST on the RUXs commission and TDS are not modelled; `adjustment` entries can carry them by
hand until then (§11).

---

## 6. The provider ledger

`vendor_ledger_entries` is insert-only. A trigger blocks UPDATE and DELETE; `idempotency_key` is
unique. Amounts are signed: **positive = RUXs owes the provider, negative = the provider owes
RUXs or has been paid**.

| `type` | Sign | Idempotency key |
| --- | --- | --- |
| `earning` | ≥ 0 | `sess:{kind}:{id}:earning` |
| `commission` | ≤ 0 | `sess:{kind}:{id}:commission` |
| `payment_fee` | ≤ 0 | `sess:{kind}:{id}:fee` |
| `earning_reversal` | ≤ 0 | `sess:{kind}:{id}:earning:rev` |
| `commission_reversal` | ≥ 0 | `sess:{kind}:{id}:commission:rev` |
| `payment_fee_reversal` | ≥ 0 | `sess:{kind}:{id}:fee:rev` |
| `payout` | ≤ 0 | `payout:{payoutId}:paid` |
| `payout_reversal` | ≥ 0 | `payout:{payoutId}:reversed` |
| `adjustment` | ± (never 0) | `adj:{uuid from the admin form}` |

`kind` is `booking`, `kids_booking` or `kids_enrollment`. Each entry also stores
`source_kind` / `source_id`, the `gross_paise` it was computed from, `rate_bps`, and
`available_at`: the instant it starts counting toward a payout (the hold). Reversals,
adjustments and payouts are available at once.

```
balance      = collections net            (orders + bills, computed as before)
             + Σ ledger entries           (sessions, adjustments, payouts)
on hold      = Σ entries with available_at in the future
reserved     = open payouts (requested, draft, approved, processing)
available    = max(0, balance − on hold − reserved)
owed to RUXs = max(0, −(balance − on hold))
```

`core/provider-ledger.ts` holds this maths; `computeVendorBalance()` returns it with the old
field names kept (`settledPaise`, `feePaise`, `pendingPaise`, `withdrawnPaise`, `requestedPaise`,
`availablePaise`) plus `onHoldPaise`, `owedPaise`, `balancePaise`.

`reconcileSessionLedger()` re-runs the backfill rule (prepaid adult sessions closed without an
entry) with the same keys. It runs in the cron tick and before every batch, so a posting missed
for any reason heals itself and can never double.

---

## 7. Payouts

The existing `vendor_payouts` table is reused and extended; `payout_batches` groups the rows of
one settlement run and `vendor_payout_events` is the audit trail.

**Cycle.** Weekly by default: a batch covers an IST period (suggested: last Monday to Sunday) and
includes every ledger entry whose hold ended before the period's cutoff (`period_end + 1 day`,
00:00 IST). A session completed on Sunday with a 3-day hold lands in the following week's batch.

**Payout row states**

| From | To | Who | What happens |
| --- | --- | --- | --- |
| – | `draft` | admin creates a batch | one row per provider whose available balance at the cutoff is at least the minimum and who has no other open payout. Amount is reserved |
| – | `requested` | owner (existing "Withdraw") | whole available balance; one open payout at a time |
| `draft` | `approved` | admin approves the batch | amount is re-checked against the ledger under the provider lock; lowered if the balance fell, dropped if below the minimum |
| `draft` | `rejected` | admin removes a line | reservation released; the money rolls into the next batch |
| `approved` | `processing` | admin starts transfers | marks that the bank file / UPI run has begun |
| `requested`, `approved`, `processing` | `paid` | admin, with the UTR | posts `payout` −amount on the ledger |
| `requested` | `rejected` | admin | reservation released |
| `approved`, `processing` | `failed` | admin, with a reason | nothing was debited; reservation released |
| `paid` | `reversed` | admin, with a reason (bank returned the money) | posts `payout_reversal` +amount |

Batch status is a roll-up of its rows: `draft` → `approved` → `processing` → `paid` (every row
closed, at least one paid) or `failed` (every row failed, rejected or reversed); a draft can be
`cancelled`.

**Why money cannot leave twice**

1. Every payout mutation takes the per-provider advisory lock (`payout:{vendorId}`).
2. An open payout reserves its amount, and a provider can have only one open payout.
3. Marking paid posts a ledger debit keyed `payout:{id}:paid`; the unique key makes a replay a no-op.
4. A batch is unique per period and scope (`payout_batches.idempotency_key`); a row is unique per batch and provider (`vendor_payouts.idempotency_key`). Re-submitting a form returns the existing batch.
5. A UTR already recorded on another paid payout is refused.

**Thresholds.** Minimum payout (`session_payout_min_paise`). Balances below it, and negative
balances, carry forward untouched.

**Last check before money moves.** Marking a payout paid re-reads the provider's balance under
the lock. If a refund or debit after approval took it below the payout amount, the transfer is
refused: the admin marks it failed and the next batch pays the smaller amount.

**Order and bill money in a batch.** Collections are not on the ledger (see §2), so they have no
hold and no posting date: a batch that includes a delivery vendor pays all of that vendor's
settled collections, whatever the period. The period only bounds ledger entries. The provider
statement shows collections by the day they were paid.

**Housekeeping (cron tick, `sweepSessions`).** Every tick: a kids request nobody answered before
its start is cancelled by `system`; an unpaid online hold is released; a session paid online that
the provider never closed is marked attended after `session_auto_complete_hours`; then
`reconcileSessionLedger` posts entries for any prepaid adult session closed without them.
Workshop seats are not auto-completed (none can be prepaid yet).

**Audit.** `vendor_payout_events` records every state change with actor, from/to status, note
and time. The UPI id the money was sent to is snapshotted on the payout row.

---

## 8. Policy settings

Stored on the single `platform_settings` row, edited at `/admin/payouts/policy`. Defaults are
the conservative choice: they match what the product already did, or favour the household.

| Setting | Column | Default | Meaning |
| --- | --- | --- | --- |
| Commission | `vendors.commission_bps` (per provider) | 0 | RUXs fee on prepaid sessions |
| Commission on cash sessions | `session_cash_commission` | off | charge the same rate on pay-at-session classes, as a receivable |
| Hold | `session_hold_days` | 3 | days after a session closes before its earning can be paid out |
| Payout cycle | `session_payout_cycle` | `weekly` | which period the batch form suggests |
| Minimum payout | `session_payout_min_paise` | ₹100 | smaller balances carry forward |
| Late cancellation charge | `session_late_cancel_charge_bps` | 100% | share of the price kept when a household cancels inside the provider's cutoff |
| No-show charge | `session_no_show_charge_bps` | 100% | share kept when the household does not turn up to a prepaid session |
| Cancellation cutoff | `vendors.cancel_cutoff_hours` (per provider) | 3 h | free cancellation until this long before the start |
| Workshop cancellation cutoff | `session_workshop_cancel_hours` | 48 h | free cancellation until this long before the workshop's first day (00:00 IST) |
| Auto-complete | `session_auto_complete_hours` | 72 h | a prepaid session nobody closed is marked attended this long after it ends |
| Payment fee pass-through | `session_payment_fee_bps` | 0 | gateway cost charged to the provider on prepaid sessions |

---

## 9. Reconciliation

A provider statement for any IST period is **computed from the ledger alone**
(`buildStatement()` in `core/provider-ledger.ts`):

```
opening balance   Σ entries before the period
+ sessions        one row per session: date, class, gross, commission, fees, net
+ adjustments
− payouts         each with its reference
= closing balance
```

plus counts (sessions delivered, no-shows charged) and totals (gross, commission, fees, net,
paid). Running it twice gives the same numbers; nothing in it reads a mutable status. Order and
bill collections are shown as one separate line (their current computed net), since they are
not on the ledger yet.

Admin: `/admin/payouts` (totals, action queue, batches with status / period / provider-type
filters, balances), `/admin/payouts/batches/[id]` (review, approve, record UTRs, fail, reverse,
audit trail), `/admin/payouts/providers/[vendorId]` (statement, ledger, adjust, refund a closed
session), `/admin/payouts/policy`.
Provider: `/merchant-panel/[vendor]/earnings` (balance, next payout, history, per-class
breakdown, statement by month).

---

## 10. What each party sees

| | Household | Provider | Admin |
| --- | --- | --- | --- |
| Where | `/app/bookings/[id]`, `/app/kids/bookings/[id]`, `/app/kids/bookings/seat/[id]` | Calendar and Today (`/merchant-panel/[vendor]/bookings`), Earnings | `/admin/payouts`, batch and provider pages, `/admin/bookings` |
| Status words | Awaiting provider · Pay to confirm · Confirmed · Completed · Missed · Declined · Cancelled by you / by the provider | Needs your approval · Awaiting payment · Confirmed · Needs closing · Attended · No-show · Declined · Cancelled by client / by you | the stored status plus who and when |
| Timeline | Requested → Confirmed → Session → Completed, with times; stops early on cancel with who and why | same events with the actor | same, plus ledger entries and payout |
| Payment | one line from §4 and, when relevant, the refund amount and state | Paid online / Collect at session / Collected / Refund due, and per session: earned, RUXs fee, net, "On hold until …", "In payout …", "Paid out" | everything, plus refund and reverse |
| Never shown | the provider's phone number, commission, payout data | other providers; household payment instruments | – |

---

## 11. Deferred

| Item | Why | What it needs |
| --- | --- | --- |
| Online checkout for kids sessions and workshops | `payments` is tied to `customers` and `bookings`; the kids forms are pay-at-session only | a `kids_booking` / `kids_enrollment` purpose on `payments`, a Pay button, a `settle.ts` branch. The lifecycle and ledger already treat a kids row with `payment_mode = online`, `payment_status = paid` as prepaid |
| Holiday pass checkout and the provider's share of a pass | purchases are closed, so RUXs holds no pass money | a pass purchase payment, then a rule for when the provider earns (at redemption, per session price, is the natural one). Until then a `pass_redeemed` session posts nothing and cancelling it does not return the credit |
| Reschedule that keeps the payment | needs slot re-validation and its own UI | `rescheduled_from_id` and a move action |
| Workshop waitlist and per-day attendance | not modelled today | status `waitlisted` exists in the check; attendance is one mark per seat |
| Order and bill collections on the ledger | must not change checkout or delivery settlement in this change | post an entry when an online order is delivered or a bill is paid, then drop the computed stream |
| GST on commission, TDS, invoices to providers | no tax model yet | entry types and a rate; use `adjustment` until then |
| Automatic bank payouts (RazorpayX / UPI API) | transfers are manual | `processing` already exists for the in-flight state |
| Automatic batch creation on a schedule | admin creates batches by hand | a cron step calling `createPayoutBatch` for the last closed period |
| Auto-closing workshop seats | no seat can be prepaid yet, so nothing is owed on them | include seats in `sweepSessions` once workshop checkout exists |
| Deleting a provider who has ledger entries | the ledger is append-only and references the vendor, so the row cannot be removed | suspend or archive the provider instead; the admin delete already falls back to that |
| Netting a provider debt against a card or UPI mandate | RUXs does not auto-debit | negative balances carry forward only |
