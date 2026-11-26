import Link from "next/link";
import { ChevronDown, LifeBuoy, MessageSquare, Plus } from "lucide-react";
import { getMyTickets } from "@/features/support/queries";
import { TICKET_CATEGORIES, TICKET_STATUS_LABELS, type TicketCategory, type TicketStatus } from "@/core/tickets";
import { RaiseTicketModal } from "@/features/support/components/raise-ticket-modal";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Help and support" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

const STATUS_TONE: Record<string, PillTone> = {
  open: "warn",
  in_progress: "info",
  resolved: "good",
  closed: "neutral",
};

const linkClass =
  "inline-flex min-h-11 items-center text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export default async function TicketsPage() {
  const tickets = await getMyTickets();

  return (
    <div className="pb-10">
      <ScreenHeader title="Help and support" back="/app/account" backLabel="Back to Account" />
      <div className="space-y-8 px-4 pt-4">
        {tickets.length === 0 ? (
          <AppEmptyState
            icon={LifeBuoy}
            title="No tickets yet"
            body="A problem with an order, delivery or bill? Tell us and we follow up."
            action={<RaiseTicketModal triggerText="New ticket" triggerClassName={actionClass()} triggerIcon={<Plus className="h-4 w-4" aria-hidden="true" />} />}
          />
        ) : (
          <>
            <RaiseTicketModal triggerText="New ticket" triggerClassName={actionClass("daily", "primary", "w-full")} triggerIcon={<Plus className="h-4 w-4" aria-hidden="true" />} />

            <Section title="Your tickets">
              <ul role="list" className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                {tickets.map((t) => {
                  const category = TICKET_CATEGORIES[t.category as TicketCategory]?.label ?? t.category;
                  return (
                    <li key={t.id}>
                      <details className="group">
                        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors hover:bg-app-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold leading-snug text-ink">{t.subject}</span>
                            <span className="block truncate text-[13px] leading-snug text-muted">
                              {t.number} · {dateFmt.format(t.createdAt)}
                            </span>
                          </span>
                          <Pill tone={STATUS_TONE[t.status] ?? "neutral"} className="shrink-0">
                            {TICKET_STATUS_LABELS[t.status as TicketStatus] ?? t.status}
                          </Pill>
                          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                        </summary>
                        <div className="space-y-3 px-4 pb-4 text-[15px] leading-relaxed text-ink">
                          <p className="text-[13px] text-muted">
                            {category}
                            {t.vendorName ? ` · ${t.vendorName}` : ""}
                          </p>
                          <p className="whitespace-pre-line break-words">{t.description}</p>
                          {(t.orderId || t.bookingId) && (
                            <div className="flex flex-wrap gap-x-4">
                              {t.orderId && (
                                <Link href={`/app/orders/${t.orderId}`} className={linkClass}>
                                  View order
                                </Link>
                              )}
                              {t.bookingId && (
                                <Link href={`/app/bookings/${t.bookingId}`} className={linkClass}>
                                  View booking
                                </Link>
                              )}
                            </div>
                          )}
                          {t.resolution && (
                            <div className="border-t border-line pt-3">
                              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-good">
                                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                                Reply from RUXs{t.resolvedAt ? ` · ${dateFmt.format(t.resolvedAt)}` : ""}
                              </p>
                              <p className="mt-1 whitespace-pre-line break-words">{t.resolution}</p>
                            </div>
                          )}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </Section>
          </>
        )}

        <p className="text-center text-[13px] leading-relaxed text-muted">
          Urgent? Email{" "}
          <a href="mailto:adminruxs@gmail.com" className="font-semibold text-accent hover:underline">
            adminruxs@gmail.com
          </a>{" "}
          or WhatsApp{" "}
          <a href="https://wa.me/919610201507" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
            9610201507<span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </p>
      </div>
    </div>
  );
}
