import Link from "next/link";
import { ChevronDown, LifeBuoy, Mail, MessageCircle, MessageSquare, Plus } from "lucide-react";
import { getMyTickets } from "@/features/support/queries";
import { TICKET_CATEGORIES, TICKET_STATUS_LABELS, type TicketCategory, type TicketStatus } from "@/core/tickets";
import { RaiseTicketModal } from "@/features/support/components/raise-ticket-modal";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Help and support" };

type TicketRow = Awaited<ReturnType<typeof getMyTickets>>[number];

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

const STATUS_TONE: Record<string, PillTone> = {
  open: "warn",
  in_progress: "info",
  resolved: "good",
  closed: "neutral",
};

/** Sentence case for the household (the shared label is title case for admin). */
const STATUS_WORD: Record<string, string> = { in_progress: "In progress" };

const linkClass = actionClass("daily", "quiet", "-ml-2 px-2", "sm");

const isOpen = (t: TicketRow) => t.status === "open" || t.status === "in_progress";

/**
 * One ticket as an expandable row: subject, status Pill on the sub line, then the
 * description and the reply. Composed locally: the kit ListRow does not disclose.
 */
function TicketItem({ t }: { t: TicketRow }) {
  const category = TICKET_CATEGORIES[t.category as TicketCategory]?.label ?? t.category;
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ui-body font-semibold text-ink">{t.subject}</span>
            <span className="mt-1 flex min-w-0 items-center gap-2">
              <Pill tone={STATUS_TONE[t.status] ?? "neutral"} className="shrink-0">
                {STATUS_WORD[t.status] ?? TICKET_STATUS_LABELS[t.status as TicketStatus] ?? t.status}
              </Pill>
              <span className="min-w-0 truncate text-ui-caption tabular-nums text-muted">
                {t.number} · {dateFmt.format(t.createdAt)}
              </span>
            </span>
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-150 ease-ui group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="space-y-3 border-t border-line px-4 pb-4 pt-3 text-ui-body text-ink">
          <p className="text-ui-caption text-muted">
            {category}
            {t.vendorName ? ` · ${t.vendorName}` : ""}
          </p>
          <p className="whitespace-pre-line [overflow-wrap:anywhere]">{t.description}</p>
          {(t.orderId || t.bookingId) && (
            <div className="flex flex-wrap gap-x-4">
              {t.orderId && (
                <Link href={`/app/orders/${t.orderId}`} className={linkClass}>
                  View order
                </Link>
              )}
              {t.bookingId && (
                <Link href={`/app/bookings/${t.bookingId}`} className={linkClass}>
                  View session
                </Link>
              )}
            </div>
          )}
          {t.resolution && (
            <div className="rounded-ui-control bg-sunken p-3">
              <p className="flex items-center gap-1.5 text-ui-caption font-semibold text-good">
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                Reply from RUXs{t.resolvedAt ? ` · ${dateFmt.format(t.resolvedAt)}` : ""}
              </p>
              <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{t.resolution}</p>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

export default async function TicketsPage() {
  const tickets = await getMyTickets();
  const open = tickets.filter(isOpen);
  const closed = tickets.filter((t) => !isOpen(t));
  const newTicket = (
    <RaiseTicketModal
      triggerText="New ticket"
      triggerClassName={actionClass("daily", "primary", tickets.length > 0 ? "w-full" : undefined)}
      triggerIcon={<Plus className="h-5 w-5" aria-hidden="true" />}
    />
  );

  return (
    <ActivityScreen header={<ScreenHeader title="Help and support" back="/app/account" backLabel="Back to Account" />}>
      {tickets.length === 0 ? (
        <AppEmptyState icon={LifeBuoy} title="No tickets yet" body="A problem with an order, a delivery or a bill? Tell us and we'll follow up." action={newTicket} />
      ) : (
        <>
          {newTicket}
          {open.length > 0 && (
            <Section title="Open" lead="We reply here and by email">
              <ListGroup label="Open tickets">
                {open.map((t) => (
                  <TicketItem key={t.id} t={t} />
                ))}
              </ListGroup>
            </Section>
          )}
          {closed.length > 0 && (
            <Section title="Closed">
              <ListGroup label="Closed tickets">
                {closed.map((t) => (
                  <TicketItem key={t.id} t={t} />
                ))}
              </ListGroup>
            </Section>
          )}
        </>
      )}

      <Section title="Urgent?">
        <ListGroup label="Contact RUXs">
          <ListRow href="mailto:adminruxs@gmail.com" icon={Mail} title="Email us" sub="adminruxs@gmail.com" />
          <ListRow href="https://wa.me/919610201507" icon={MessageCircle} title="WhatsApp us" sub="96102 01507" />
        </ListGroup>
      </Section>
    </ActivityScreen>
  );
}
