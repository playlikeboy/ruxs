import { notFound } from "next/navigation";
import { CalendarClock, CalendarDays, Clock, Home, LifeBuoy, MapPin, Star, Store, Video } from "lucide-react";
import { formatINR } from "@/core/money";
import { MODE_LABEL, formatSlotTime } from "@/core/booking";
import { canTransition, isPrepaid, type TimelineInput } from "@/core/session-lifecycle";
import { cancelPreview } from "@/core/session-money";
import { dayLabelIST, todayIST } from "@/core/time";
import { getMyBooking } from "@/features/bookings/queries";
import { SessionPayment, SessionStatusCard } from "@/features/bookings/components/session-status";
import { getSessionPolicy } from "@/features/payouts/policy";
import { CancelBookingButton } from "@/features/bookings/components/booking-buttons";
import { PayBookingButton } from "@/features/payments/components/pay-buttons";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { Notice } from "@/components/app-ui/notice";
import { FactList } from "@/components/app-ui/fact-list";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { AppButtonLink } from "@/components/app-ui/button";

export const metadata = { title: "Session" };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await getMyBooking(id);
  if (!row) notFound();
  const { booking: b } = row;
  const now = new Date();
  const ModeIcon = b.mode === "home" ? Home : b.mode === "online" ? Video : MapPin;
  const heldUntil = b.status === "held" && b.heldUntil != null && b.heldUntil > now ? b.heldUntil : null;
  const holdExpired = b.status === "held" && !heldUntil;
  const session: TimelineInput = { kind: "booking", status: b.status, startsAt: b.startsAt, endsAt: b.endsAt, heldUntil: b.heldUntil, confirmedAt: b.confirmedAt, cancelledBy: b.cancelledBy, paymentMode: b.paymentMode, paymentStatus: b.paymentStatus, collectedAt: b.collectedAt, refundPaise: b.refundPaise, createdAt: b.createdAt, closedAt: b.closedAt, cancelledAt: b.cancelledAt, cancelReason: b.cancelReason };
  const cancellable = canTransition(session, "cancel", "household", now).ok;
  const policy = cancellable ? await getSessionPolicy() : null;
  const cancel = policy ? cancelPreview({ startsAt: b.startsAt, now, cutoffHours: row.cancelCutoffHours, prepaid: isPrepaid(session), pricePaise: b.pricePaise, lateCancelChargeBps: policy.lateCancelChargeBps }) : null;
  const finished = ["done", "cancelled", "no_show"].includes(b.status);
  const where =
    b.mode === "home"
      ? b.address
      : b.mode === "studio"
        ? `${row.vendorName}, ${row.vendorArea}, ${row.vendorCity}`
        : "The provider shares a video link before the session.";

  const day = dayLabelIST(todayIST(b.startsAt));
  const time = `${formatSlotTime(b.startsAt)} – ${formatSlotTime(b.endsAt)}`;

  return (
    <ActivityScreen
      header={<ScreenHeader title={row.serviceName ?? "Session"} subtitle={b.number} back="/app/bookings" backLabel="Back to Sessions" />}
      footer={
        heldUntil ? (
          <StickyActionBar>
            <ActionSummary caption={`Held until ${formatSlotTime(heldUntil)}`} value={formatINR(b.pricePaise)} />
            <div className="shrink-0">
              <PayBookingButton bookingId={b.id} pricePaise={b.pricePaise} block={false} />
            </div>
          </StickyActionBar>
        ) : undefined
      }
    >
      <Section title="Status">
        {holdExpired ? (
          <Notice kind="warn" title="The hold ran out">
            The 15-minute hold ended before payment. Book again to get a slot.
          </Notice>
        ) : (
          <SessionStatusCard session={session} now={now} />
        )}
        {heldUntil && (
          <Notice kind="info" title={`Slot held until ${formatSlotTime(heldUntil)}`}>
            Pay before then to keep it.
          </Notice>
        )}
      </Section>

      <FactList
        items={[
          { icon: CalendarDays, label: "Day", value: day },
          { icon: Clock, label: "Time", value: <span className="tabular-nums">{row.durationMinutes ? `${formatSlotTime(b.startsAt)} · ${row.durationMinutes} min` : time}</span> },
          { icon: ModeIcon, label: "Where", value: MODE_LABEL[b.mode] ?? b.mode },
          { icon: Store, label: "With", value: row.vendorName },
        ]}
      />

      <Section title={b.mode === "online" ? "Joining" : "Address"}>
        <div className="flex gap-3 rounded-ui-card border border-line bg-surface p-4">
          <ModeIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-deep" aria-hidden="true" />
          <p className="min-w-0 text-ui-body text-ink [overflow-wrap:anywhere]">{where}</p>
        </div>
      </Section>

      <Section title="Payment">
        <SessionPayment session={session} pricePaise={b.pricePaise} now={now} />
        {b.notes && <p className="text-ui-caption text-muted [overflow-wrap:anywhere]">Your note: {b.notes}</p>}
      </Section>

      {(finished || cancellable) && (
        <div className="space-y-3">
          {finished && (
            <AppButtonLink variant="secondary" block icon={CalendarClock} href={`/app/store/${row.vendorSlug}`}>
              Book again
            </AppButtonLink>
          )}
          {cancellable && cancel && (
            <div className="space-y-2">
              <CancelBookingButton
                bookingId={b.id}
                confirmText={
                  cancel.chargedPaise > 0
                    ? `Cancel this session? It is inside the ${row.cancelCutoffHours}-hour window, so ${formatINR(cancel.chargedPaise)} is kept${cancel.refundPaise > 0 ? ` and ${formatINR(cancel.refundPaise)} comes back to you` : " and nothing is refunded"}.`
                    : cancel.refundPaise > 0
                      ? `Cancel this session? ${formatINR(cancel.refundPaise)} comes back to you.`
                      : "Cancel this session?"
                }
              />
              <p className="text-center text-ui-caption text-muted">
                {!cancel.late
                  ? `Free to cancel until ${dayLabelIST(todayIST(cancel.freeUntil))}, ${formatSlotTime(cancel.freeUntil)}.`
                  : cancel.chargedPaise > 0
                    ? `Free cancellation ended ${row.cancelCutoffHours} h before the session. Cancelling now keeps ${formatINR(cancel.chargedPaise)}.`
                    : "You can still cancel. Nothing is charged."}
              </p>
            </div>
          )}
        </div>
      )}

      <Section title="Help">
        <ListGroup label="Help with this session">
          <ListRow href={`/app/store/${row.vendorSlug}`} icon={Store} title={row.vendorName} sub="See services and slots" />
          {b.status === "done" && <ListRow href={`/app/store/${row.vendorSlug}#reviews`} icon={Star} title={`Rate ${row.vendorName}`} sub="Help other families choose" />}
          <ListRow href="/app/tickets" icon={LifeBuoy} title="Help and support" sub="Report a problem with this session" />
        </ListGroup>
      </Section>
    </ActivityScreen>
  );
}
