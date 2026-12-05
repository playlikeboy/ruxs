import Link from "next/link";
import { ExternalLink, MapPin } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { buttonClass } from "@/components/ui/button";
import { formatINR } from "@/core/money";
import { IST_TIMEZONE } from "@/core/time";
import { auditActionLabel, type VendorTab } from "@/core/vendor-admin";
import { VENDOR_TYPE_INFO, canUseModule, toVendorType } from "@/core/vendor-types";
import { getOnboardCategories } from "@/features/admin/queries";
import {
  getAdminVendorActivity,
  getAdminVendorBilling,
  getAdminVendorCatalogue,
  getAdminVendorHouseholds,
  getAdminVendorOrders,
  getAdminVendorOverview,
  getAdminVendorProfile,
  getAdminVendorTeam,
  type AdminVendorSummary,
  type VendorAuditRow,
} from "@/features/admin/vendor-queries";
import { getAdminVendorReviews } from "@/features/reviews/queries";
import { HideReviewButton } from "@/features/reviews/components/moderation-buttons";
import { Stars } from "@/features/reviews/components/rating-badge";
import { CredentialsPanel } from "./credentials-panel";
import { VendorCatalogueList } from "./vendor-catalogue-panel";
import { VendorDangerZone } from "./vendor-danger-zone";
import { VendorForm } from "./vendor-form";
import { VendorKidsVetting } from "./vendor-kids-vetting";
import { VendorNoteForm } from "./vendor-notes";
import { VendorStatusControls } from "./vendor-status-controls";
import { VendorTeamPanel } from "./vendor-team-panel";
import { VendorTypeProfileForm } from "./vendor-type-profile-form";

type Vendor = AdminVendorSummary["vendor"];

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST_TIMEZONE });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: IST_TIMEZONE });
export const fmtDate = (d: Date) => dateFmt.format(d);
const fmtDateTime = (d: Date) => dateTimeFmt.format(d);

const str = (n: number | null) => (n == null ? "" : String(n));
/** "out_for_delivery" as "Out for delivery". */
const words = (s: string) => s.replace(/_/g, " ");
const sentence = (s: string) => {
  const w = words(s);
  return w.charAt(0).toUpperCase() + w.slice(1);
};

export function vendorTabHref(vendorId: string, tab: VendorTab) {
  return tab === "overview" ? `/admin/vendors/${vendorId}` : `/admin/vendors/${vendorId}?tab=${tab}`;
}

/** Status as words plus colour, the same three states everywhere in the vendor area. */
export function VendorStatusPill({ status }: { status: string }) {
  const [label, tone, dot] =
    status === "active" ? ["Active", "border-good/20 bg-good/10 text-good", "bg-good"] : status === "suspended" ? ["Suspended", "border-bad/20 bg-bad/10 text-bad", "bg-bad"] : ["Pending review", "border-warn/20 bg-warn/10 text-warn", "bg-warn"];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", tone)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden="true" />
      {label}
    </span>
  );
}

function Section({ title, action, children, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="rounded-card border border-line bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function SectionLink({ href, children, external }: { href: string; children: React.ReactNode; external?: boolean }) {
  return (
    <Link href={href} target={external ? "_blank" : undefined} className="inline-flex min-h-11 items-center gap-1 rounded-control text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      {children}
      {external && <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
    </Link>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[12px] bg-bg px-3 py-4 text-sm text-muted">{children}</p>;
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="shrink-0 text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StatusChip({ value }: { value: string }) {
  const good = ["delivered", "done", "completed", "paid", "approved", "passed", "published"];
  const bad = ["cancelled", "rejected", "failed", "refund_due", "no_show", "flagged", "suspended"];
  const tone = good.includes(value) ? "bg-good/10 text-good" : bad.includes(value) ? "bg-bad/10 text-bad" : "bg-bg text-muted";
  return <span className={cn("inline-block shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", tone)}>{sentence(value)}</span>;
}

function ActivityList({ rows }: { rows: VendorAuditRow[] }) {
  return (
    <ol className="divide-y divide-line">
      {rows.map((r) => {
        const data = r.data as Record<string, unknown>;
        const changed = data.changed && typeof data.changed === "object" ? Object.keys(data.changed as object) : [];
        const detail = [
          typeof data.reason === "string" && data.reason ? `Reason: ${data.reason}` : "",
          typeof data.note === "string" ? data.note : "",
          changed.length ? `Changed: ${changed.join(", ")}` : "",
          typeof data.email === "string" ? data.email : "",
          typeof data.name === "string" && r.action.startsWith("vendor.item") ? data.name : "",
          typeof data.from === "string" && typeof data.to === "string" ? `${data.from} to ${data.to}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={r.id} className="py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold text-ink">{auditActionLabel(r.action)}</span>
              <time dateTime={r.createdAt.toISOString()} className="text-xs tabular-nums text-muted">
                {fmtDateTime(r.createdAt)}
              </time>
            </div>
            {detail && <p className="mt-0.5 whitespace-pre-line break-words text-muted">{detail}</p>}
            <p className="mt-0.5 break-all text-xs text-muted">{r.actor}</p>
          </li>
        );
      })}
    </ol>
  );
}

// ─── Overview ────────────────────────────────────────────────────────

export async function OverviewSection({ data }: { data: AdminVendorSummary }) {
  const { vendor, categoryLabel } = data;
  const type = toVendorType(vendor.vendorType, vendor.businessType);
  const booking = vendor.businessType === "booking";
  const { notes, recent, application, liveItems } = await getAdminVendorOverview(vendor.id);

  // Only gaps that are true in the database right now.
  const gaps: { text: string; tab: VendorTab; cta: string }[] = [];
  if (!vendor.loginId) gaps.push({ text: "No merchant login: the owner cannot sign in.", tab: "team", cta: "Generate login" });
  if (liveItems === 0) gaps.push({ text: `No live ${VENDOR_TYPE_INFO[type].nouns.catalogue.toLowerCase()}: households see an empty page.`, tab: "catalogue", cta: "Open catalogue" });
  if (vendor.latitude == null) gaps.push({ text: "No map pin: the store is missing from distance-based discovery.", tab: "edit", cta: "Add pin" });
  if (!vendor.upiVpa) gaps.push({ text: "No payout UPI ID: payouts cannot be sent.", tab: "edit", cta: "Add UPI ID" });
  if (vendor.status === "active" && !vendor.acceptingOrders && !booking) gaps.push({ text: "One-time orders are paused.", tab: "edit", cta: "Review" });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
      <div className="space-y-4">
        {gaps.length > 0 && (
          <Section title="Needs attention">
            <ul className="divide-y divide-line">
              {gaps.map((g) => (
                <li key={g.text} className="flex flex-wrap items-center justify-between gap-x-4 py-1.5 text-sm">
                  <span className="min-w-0 text-ink">{g.text}</span>
                  <SectionLink href={vendorTabHref(vendor.id, g.tab)}>{g.cta}</SectionLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Store details" action={<SectionLink href={vendorTabHref(vendor.id, "edit")}>Edit details</SectionLink>}>
          {vendor.description && <p className="mb-3 text-sm leading-relaxed text-ink">{vendor.description}</p>}
          <Facts
            rows={[
              [
                "Phone",
                <a key="p" href={`tel:${vendor.phone}`} className="font-mono text-accent hover:underline">
                  {vendor.phone}
                </a>,
              ],
              ["Category", categoryLabel ?? vendor.categoryId ?? "Not set"],
              ["Store URL", <span key="s" className="font-mono">{vendor.slug}</span>],
              [
                "Location",
                <span key="l">
                  {vendor.area}, {vendor.city}
                  {vendor.mapsUrl && (
                    <>
                      {" · "}
                      <a href={vendor.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-accent hover:underline">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Map
                      </a>
                    </>
                  )}
                </span>,
              ],
              ["Map pin", vendor.latitude != null && vendor.longitude != null ? <span key="c" className="font-mono tabular-nums">{vendor.latitude.toFixed(4)}, {vendor.longitude.toFixed(4)}</span> : "Not set"],
              [booking ? "Home-visit radius" : "Delivery radius", `${vendor.serviceRadiusKm} km`],
              [booking ? "Visit fee" : "Delivery fee", formatINR(vendor.deliveryFeePaise)],
              ...(booking ? [] : ([["Minimum order", formatINR(vendor.minOrderPaise)]] as [string, React.ReactNode][])),
              ["RUXs fee on online payments", `${vendor.commissionBps / 100}%`],
              ["GST", vendor.gstBps === 0 ? "Not registered" : `${vendor.gstBps / 100}% (${vendor.pricesIncludeGst ? "included in prices" : "added to prices"})`],
              ...(vendor.discountBps > 0 ? ([["Store-wide discount", `${vendor.discountBps / 100}%`]] as [string, React.ReactNode][]) : []),
              ["Payout UPI ID", vendor.upiVpa ? <span key="u" className="font-mono">{vendor.upiVpa}</span> : "Not set"],
              ["Plan", <span key="pl" className="capitalize">{vendor.plan}</span>],
              ...(booking ? [] : ([["One-time orders", vendor.acceptingOrders ? "Open" : "Paused"]] as [string, React.ReactNode][])),
              ["Last edited", fmtDateTime(vendor.updatedAt)],
            ]}
          />
        </Section>

        {application && (
          <Section title="Application">
            <p className="text-sm text-ink">
              Applied by {application.ownerName} on {fmtDate(application.createdAt)}
              {application.email ? ` · ${application.email}` : ""}.
            </p>
            {application.adminNotes && <p className="mt-2 whitespace-pre-line rounded-[12px] bg-bg px-3 py-2.5 text-sm text-muted">{application.adminNotes}</p>}
          </Section>
        )}
      </div>

      <div className="space-y-4">
        <Section title={`Internal notes${notes.length ? ` (${notes.length})` : ""}`}>
          <VendorNoteForm vendorId={vendor.id} />
          {notes.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No notes yet. Notes are visible to admins only and are never edited or deleted.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {notes.map((nrow) => (
                <li key={nrow.id} className="py-2.5 text-sm">
                  <p className="whitespace-pre-line break-words text-ink">{String((nrow.data as Record<string, unknown>).note ?? "")}</p>
                  <p className="mt-0.5 break-all text-xs text-muted">
                    {nrow.actor} · {fmtDateTime(nrow.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Recent admin activity" action={recent.length > 0 ? <SectionLink href={vendorTabHref(vendor.id, "activity")}>All activity</SectionLink> : undefined}>
          {recent.length === 0 ? <p className="text-sm text-muted">Nothing recorded yet. Status changes, edits, password resets and team changes appear here.</p> : <ActivityList rows={recent} />}
        </Section>
      </div>
    </div>
  );
}

// ─── Catalogue ───────────────────────────────────────────────────────

export async function CatalogueSection({ vendor }: { vendor: Vendor }) {
  const type = toVendorType(vendor.vendorType, vendor.businessType);
  const info = VENDOR_TYPE_INFO[type];
  const kids = canUseModule(type, "kids");
  const cat = await getAdminVendorCatalogue(vendor.id);
  const panelPath = kids ? "kids" : info.fulfilment === "booking" ? "services" : "products";

  // The type's own table first; any other table only when it holds rows (legacy data).
  const groups = [
    { key: "products", title: info.fulfilment === "delivery" ? info.nouns.catalogue : "Products", items: cat.products, show: info.fulfilment === "delivery" || cat.products.length > 0 },
    { key: "services", title: !kids && info.fulfilment === "booking" ? info.nouns.catalogue : "Services", items: cat.services, show: (!kids && info.fulfilment === "booking") || cat.services.length > 0 },
    { key: "kidsServices", title: "Classes & sessions", items: cat.kidsServices, show: kids || cat.kidsServices.length > 0 },
    { key: "workshops", title: "Workshops & camps", items: cat.workshops, show: kids || cat.workshops.length > 0 },
  ].filter((g) => g.show);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="min-w-0 max-w-2xl text-sm text-muted">Rename, re-price, hide or archive items for the merchant. New items, photos, schedules and type-specific details are added in their panel.</p>
        {vendor.status !== "suspended" && (
          <SectionLink href={`/merchant-panel/${vendor.slug}/${panelPath}`} external>
            Open their catalogue as support
          </SectionLink>
        )}
      </div>
      {groups.map((g) => (
        <Section key={g.key} title={`${g.title} (${g.items.filter((i) => !i.archived).length})`}>
          <VendorCatalogueList vendorId={vendor.id} items={g.items} noun={g.title} />
        </Section>
      ))}
    </div>
  );
}

// ─── Orders ──────────────────────────────────────────────────────────

export async function OrdersSection({ vendor }: { vendor: Vendor }) {
  const { orders, orderCounts, bookings, bookingCounts, kidsBookings } = await getAdminVendorOrders(vendor.id);
  const booking = vendor.businessType === "booking";
  const q = encodeURIComponent(vendor.name);
  const totalOrders = orderCounts.reduce((a, r) => a + r.n, 0);
  const totalBookings = bookingCounts.reduce((a, r) => a + r.n, 0);

  const counts = (rows: { status: string; n: number }[]) =>
    rows.length > 0 && (
      <ul className="mb-3 flex flex-wrap gap-1.5">
        {rows.map((r) => (
          <li key={r.status} className="rounded-full bg-bg px-2.5 py-1 text-xs text-muted">
            {sentence(r.status)} <span className="font-semibold tabular-nums text-ink">{r.n}</span>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="space-y-4">
      {(!booking || totalOrders > 0) && (
        <Section title={`App orders (${totalOrders})`} action={totalOrders > 0 ? <SectionLink href={`/admin/orders?q=${q}`}>All orders for this store</SectionLink> : undefined}>
          {counts(orderCounts)}
          {orders.length === 0 ? (
            <Empty>No app orders yet. One-time orders placed from the household app appear here.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {orders.map((o) => (
                <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-ink">
                      <span className="font-mono">{o.number}</span> · {o.customerName}
                    </p>
                    <p className="text-xs text-muted">
                      Placed {fmtDateTime(o.createdAt)} · deliver {o.deliverOn} · {words(o.paymentMode)} ({words(o.paymentStatus)})
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-mono font-semibold tabular-nums text-ink">{formatINR(o.totalPaise)}</span>
                    <StatusChip value={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {(booking || totalBookings > 0) && !(canUseModule(toVendorType(vendor.vendorType, vendor.businessType), "kids") && totalBookings === 0) && (
        <Section title={`Session bookings (${totalBookings})`} action={totalBookings > 0 ? <SectionLink href={`/admin/bookings?q=${q}`}>All bookings for this provider</SectionLink> : undefined}>
          {counts(bookingCounts)}
          {bookings.length === 0 ? (
            <Empty>No bookings yet. Sessions booked from the household app appear here.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {bookings.map((b) => (
                <li key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-ink">
                      <span className="font-mono">{b.number}</span> · {b.customerName}
                    </p>
                    <p className="text-xs text-muted">
                      {b.serviceName ?? "Service removed"} · {fmtDateTime(b.startsAt)} · {words(b.paymentStatus)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-mono font-semibold tabular-nums text-ink">{formatINR(b.pricePaise)}</span>
                    <StatusChip value={b.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {(kidsBookings.length > 0 || canUseModule(toVendorType(vendor.vendorType, vendor.businessType), "kids")) && (
        <Section title="Kids class bookings" action={<SectionLink href="/admin/kids">Kids console</SectionLink>}>
          {kidsBookings.length === 0 ? (
            <Empty>No class bookings yet.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {kidsBookings.map((b) => (
                <li key={b.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-ink">
                      <span className="font-mono">{b.number}</span> · {b.serviceName ?? "Class removed"}
                    </p>
                    <p className="text-xs text-muted">
                      {fmtDateTime(b.startsAt)} · {words(b.paymentStatus)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-mono font-semibold tabular-nums text-ink">{formatINR(b.pricePaise)}</span>
                    <StatusChip value={b.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  );
}

// ─── Households ──────────────────────────────────────────────────────

export async function HouseholdsSection({ vendor, page }: { vendor: Vendor; page: number }) {
  const type = toVendorType(vendor.vendorType, vendor.businessType);
  const noun = VENDOR_TYPE_INFO[type].nouns.customers;
  const { rows, total, totalPages, page: current } = await getAdminVendorHouseholds(vendor.id, page);
  const pageHref = (p: number) => `/admin/vendors/${vendor.id}?tab=households${p > 1 ? `&page=${p}` : ""}`;

  return (
    <Section title={`${noun} (${total})`}>
      {rows.length === 0 ? (
        <Empty>No {noun.toLowerCase()} yet. A household appears here after its first order, plan or booking with this store, or when the merchant adds it.</Empty>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {rows.map((c) => (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{c.name}</p>
                  <p className="truncate text-xs text-muted">{[c.flat, c.tower, c.society].filter((v) => v && v !== "-").join(", ") || "No address"}</p>
                  <p className="text-xs tabular-nums text-muted">
                    {c.orders} {c.orders === 1 ? "order" : "orders"} · {c.plans} {c.plans === 1 ? "plan" : "plans"} · since {fmtDate(c.createdAt)} · {c.userId ? "app account" : "added by merchant"}
                  </p>
                </div>
                <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center font-mono text-xs text-accent hover:underline">
                  {c.phone}
                </a>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <nav aria-label="Households pages" className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
              <span className="tabular-nums text-muted">
                Page {current} of {totalPages}
              </span>
              <span className="flex gap-2">
                {current > 1 && (
                  <Link href={pageHref(current - 1)} className={buttonClass("secondary", "md")}>
                    Previous
                  </Link>
                )}
                {current < totalPages && (
                  <Link href={pageHref(current + 1)} className={buttonClass("secondary", "md")}>
                    Next
                  </Link>
                )}
              </span>
            </nav>
          )}
        </>
      )}
    </Section>
  );
}

// ─── Billing & payouts (read-only) ───────────────────────────────────

export async function BillingSection({ data }: { data: AdminVendorSummary }) {
  const { vendor, balance } = data;
  const { payouts, periods, online30d, onlineAll } = await getAdminVendorBilling(vendor.id);

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Section title="Online money & payout balance" action={<SectionLink href="/admin/payouts">Payouts &amp; refunds</SectionLink>}>
        <Facts
          rows={[
            ["Available to withdraw", <span key="a" className="font-mono tabular-nums">{formatINR(balance.availablePaise)}</span>],
            ["Requested, not yet paid", <span key="r" className="font-mono tabular-nums">{formatINR(balance.requestedPaise)}</span>],
            ["Paid out so far", <span key="w" className="font-mono tabular-nums">{formatINR(balance.withdrawnPaise)}</span>],
            ["Settled online payments", <span key="s" className="font-mono tabular-nums">{formatINR(balance.settledPaise)}</span>],
            [`RUXs fee (${vendor.commissionBps / 100}%)`, <span key="f" className="font-mono tabular-nums">{formatINR(balance.feePaise)}</span>],
            ["Paid, order not yet completed", <span key="p" className="font-mono tabular-nums">{formatINR(balance.pendingPaise)}</span>],
            ["Online payments, last 30 days", <span key="o" className="font-mono tabular-nums">{formatINR(online30d.paise)} ({online30d.count})</span>],
            ["Online payments, all time", <span key="oa" className="font-mono tabular-nums">{formatINR(onlineAll.paise)} ({onlineAll.count})</span>],
            ["Payout UPI ID", vendor.upiVpa ? <span key="u" className="font-mono">{vendor.upiVpa}</span> : "Not set"],
          ]}
        />
        <p className="mt-3 text-xs text-muted">Read-only. Payouts are approved and marked paid on the Payouts &amp; refunds page.</p>
      </Section>

      <div className="space-y-4">
        <Section title="Payout requests">
          {payouts.length === 0 ? (
            <Empty>No payout requests yet.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {payouts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono font-semibold tabular-nums text-ink">{formatINR(p.amountPaise)}</p>
                    <p className="break-all text-xs text-muted">
                      Requested {fmtDate(p.requestedAt)}
                      {p.processedAt ? ` · processed ${fmtDate(p.processedAt)}` : ""}
                      {p.reference ? ` · ref ${p.reference}` : ""}
                    </p>
                  </div>
                  <StatusChip value={p.status} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Monthly bills to households" action={periods.length > 0 ? <SectionLink href={`/admin/invoices?q=${encodeURIComponent(vendor.name)}`}>Invoices</SectionLink> : undefined}>
          {periods.length === 0 ? (
            <Empty>No monthly bills generated yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[320px] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th scope="col" className="py-1.5 pr-3 font-medium">Period</th>
                    <th scope="col" className="py-1.5 pr-3 text-right font-medium">Bills</th>
                    <th scope="col" className="py-1.5 pr-3 text-right font-medium">Charged</th>
                    <th scope="col" className="py-1.5 pr-3 text-right font-medium">Paid</th>
                    <th scope="col" className="py-1.5 text-right font-medium">Closing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  {periods.map((p) => (
                    <tr key={p.period}>
                      <td className="py-2 pr-3 font-sans font-medium text-ink">{p.period}</td>
                      <td className="py-2 pr-3 text-right">{p.invoices}</td>
                      <td className="py-2 pr-3 text-right">{formatINR(p.chargesPaise)}</td>
                      <td className="py-2 pr-3 text-right">{formatINR(p.paidPaise)}</td>
                      <td className="py-2 text-right">{formatINR(p.closingPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

// ─── Team & login ────────────────────────────────────────────────────

export async function TeamSection({ vendor }: { vendor: Vendor }) {
  const { members, invites } = await getAdminVendorTeam(vendor.id);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <Section title="Merchant login">
        <CredentialsPanel vendorId={vendor.id} loginId={vendor.loginId} storeName={vendor.name} />
      </Section>
      <Section title={`Team (${members.length})`}>
        <VendorTeamPanel
          vendorId={vendor.id}
          vendorName={vendor.name}
          loginId={vendor.loginId}
          members={members.map((m) => ({
            userId: m.userId,
            role: m.role,
            // The generated login signs in with a private address; show the login ID instead.
            email: m.userId === vendor.loginUserId ? null : m.email,
            displayName: m.displayName,
            isLogin: m.userId === vendor.loginUserId,
            missing: m.missing,
            joined: fmtDate(m.createdAt),
          }))}
          invites={invites.map((i) => ({ id: i.id, email: i.email, role: i.role, sent: fmtDate(i.createdAt) }))}
        />
        <p className="mt-4 text-xs text-muted">Owners can also add their own staff and riders in their panel under Settings, Team &amp; staff access.</p>
      </Section>
    </div>
  );
}

// ─── Type-specific profile ───────────────────────────────────────────

export async function ProfileSection({ vendor }: { vendor: Vendor }) {
  const profile = await getAdminVendorProfile(vendor.id);
  if (!profile) return null;
  const info = VENDOR_TYPE_INFO[profile.type];
  return (
    <div className="space-y-4">
      {profile.isKids && (
        <Section title="Kids provider vetting" action={<SectionLink href="/admin/kids">Kids console</SectionLink>}>
          {profile.kids ? (
            <>
              <p className="mb-3 text-sm text-muted">
                Parents only see providers that are approved with a passed safety review.
                {profile.kids.verifiedAt ? ` Last reviewed ${fmtDate(profile.kids.verifiedAt)}.` : " Not reviewed yet."}
              </p>
              <VendorKidsVetting
                vendorId={vendor.id}
                verification={profile.kids.verificationStatus as "pending" | "approved" | "rejected" | "suspended"}
                safety={profile.kids.safetyReviewStatus as "pending" | "passed" | "flagged"}
                notes={profile.kids.safetyNotes ?? ""}
              />
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted">No vetting record yet, so this provider is not shown to parents. Saving creates one.</p>
              <VendorKidsVetting vendorId={vendor.id} verification="pending" safety="pending" notes="" />
            </>
          )}
        </Section>
      )}
      <Section title={`${info.label} profile`}>
        {profile.fields.length === 0 ? (
          <Empty>This vendor type has no extra profile fields.</Empty>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">The same form the owner fills in under Settings. Saving here updates their public page.</p>
            <VendorTypeProfileForm vendorId={vendor.id} slug={vendor.slug} type={profile.type} initial={profile.values} />
          </>
        )}
      </Section>
    </div>
  );
}

// ─── Reviews ─────────────────────────────────────────────────────────

export async function ReviewsSection({ vendor }: { vendor: Vendor }) {
  const reviews = await getAdminVendorReviews(vendor.id);
  const hidden = reviews.filter((r) => r.isHidden).length;
  return (
    <Section title={`Reviews (${reviews.length}${hidden ? `, ${hidden} hidden` : ""})`}>
      {reviews.length === 0 ? (
        <Empty>No reviews yet. Households can review a store after ordering from it.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className={cn("py-3 text-sm", r.isHidden && "opacity-70")}>
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-medium text-ink">{r.author}</span>
                <Stars value={r.rating} />
              </div>
              {r.comment && <p className="mt-1 break-words text-muted">{r.comment}</p>}
              {r.reply && <p className="mt-1 break-words border-l-2 border-line pl-2 text-xs text-muted">Store reply: {r.reply}</p>}
              <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {r.isHidden ? "Hidden from households" : "Public"} · {fmtDate(r.updatedAt)}
                </span>
                <HideReviewButton reviewId={r.id} hidden={r.isHidden} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

// ─── Activity ────────────────────────────────────────────────────────

export async function ActivitySection({ vendor }: { vendor: Vendor }) {
  const rows = await getAdminVendorActivity(vendor.id);
  return (
    <Section title="Admin activity">
      {rows.length === 0 ? (
        <Empty>Nothing recorded yet. Approvals, suspensions with their reasons, edits, password resets, team and catalogue changes made from this console are logged here.</Empty>
      ) : (
        <>
          <ActivityList rows={rows} />
          {rows.length === 100 && <p className="mt-2 text-xs text-muted">Showing the latest 100 entries.</p>}
        </>
      )}
      <p className="mt-3 text-xs text-muted">The log is insert-only. It records what admins did here, not what the merchant did in their own panel.</p>
    </Section>
  );
}

// ─── Edit details ────────────────────────────────────────────────────

export async function EditSection({ vendor }: { vendor: Vendor }) {
  // Only categories of this store's type: the type itself never changes.
  const sameType = (await getOnboardCategories()).filter((c) => c.vendorType === vendor.vendorType);
  return (
    <Section title="Edit details">
      <div className="max-w-3xl">
        <VendorForm
          categories={sameType}
          initial={{
            vendorId: vendor.id,
            slug: vendor.slug,
            name: vendor.name,
            phone: vendor.phone,
            upiVpa: vendor.upiVpa,
            city: vendor.city,
            area: vendor.area,
            description: vendor.description ?? "",
            latitude: str(vendor.latitude),
            longitude: str(vendor.longitude),
            serviceRadiusKm: String(vendor.serviceRadiusKm),
            deliveryFeeRupees: String(vendor.deliveryFeePaise / 100),
            minOrderRupees: String(vendor.minOrderPaise / 100),
            commissionPercent: String(vendor.commissionBps / 100),
            plan: vendor.plan as "free" | "starter" | "pro",
            acceptingOrders: vendor.acceptingOrders,
            businessType: vendor.businessType as "delivery" | "booking",
            categoryId: vendor.categoryId ?? sameType[0]?.id ?? "",
            mapsUrl: vendor.mapsUrl ?? "",
            gstPercent: String(vendor.gstBps / 100),
            pricesIncludeGst: vendor.pricesIncludeGst,
            discountPercent: String(vendor.discountBps / 100),
            bookingNoticeMinutes: String(vendor.bookingNoticeMinutes),
            cancelCutoffHours: String(vendor.cancelCutoffHours),
            coverUrl: vendor.coverUrl ?? "",
          }}
        />
      </div>
    </Section>
  );
}

// ─── Danger zone ─────────────────────────────────────────────────────

export function DangerSection({ vendor }: { vendor: Vendor }) {
  return (
    <div className="space-y-4">
      <Section title="Status">
        <p className="mb-3 text-sm text-muted">
          {vendor.status === "active"
            ? "Suspending hides the store from the app and locks its merchant panel. Orders, bills and payouts stay on record, and you can reactivate it at any time."
            : vendor.status === "suspended"
              ? "This store is suspended: hidden from the app, panel locked. Reactivating brings it back as it was."
              : "This store is waiting for review and is hidden from the app until approved."}
        </p>
        <VendorStatusControls vendorId={vendor.id} status={vendor.status} />
      </Section>
      <VendorDangerZone vendorId={vendor.id} vendorName={vendor.name} status={vendor.status} />
    </div>
  );
}
