import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, LifeBuoy, MapPin, Store, User } from "lucide-react";
import { formatINR } from "@/core/money";
import { canTransition, isPrepaid, type TimelineInput } from "@/core/session-lifecycle";
import { cancelPreview } from "@/core/session-money";
import { addDaysIST, istDateTime } from "@/core/time";
import { getMyKidsEnrollment } from "@/features/kids/queries";
import { getSessionPolicy } from "@/features/payouts/policy";
import { SessionPayment, SessionStatusCard } from "@/features/bookings/components/session-status";
import { CancelKidsButton } from "@/features/kids/components/cancel-kids-button";
import { formatDateRange, kidsDateFmt, kidsTimeFmt } from "@/features/kids/components/booking-display";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { FactList } from "@/components/app-ui/fact-list";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";

export const metadata: Metadata = { title: "Workshop seat" };

export default async function KidsSeatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await getMyKidsEnrollment(id);
  if (!row) notFound();
  const { enrollment: e, workshop, child, vendor } = row;
  const now = new Date();
  const policy = await getSessionPolicy();
  const startsAt = istDateTime(workshop.startDate, "00:00");
  const session: TimelineInput = {
    kind: "kids_enrollment",
    status: e.status,
    attendance: e.attendance,
    startsAt,
    endsAt: istDateTime(addDaysIST(workshop.endDate, 1), "00:00"),
    confirmedAt: e.status === "confirmed" || e.attendance ? e.createdAt : null,
    cancelledBy: e.cancelledBy,
    paymentMode: e.paymentMode,
    paymentStatus: e.paymentStatus,
    collectedAt: e.collectedAt,
    refundPaise: e.refundPaise,
    createdAt: e.createdAt,
    closedAt: e.attendanceMarkedAt,
    cancelledAt: e.cancelledAt,
    cancelReason: e.cancellationReason,
  };
  const cancellable = canTransition(session, "cancel", "household", now).ok;
  const cancel = cancellable ? cancelPreview({ startsAt, now, cutoffHours: policy.workshopCancelHours, prepaid: isPrepaid(session), pricePaise: e.priceSnapshotPaise, lateCancelChargeBps: policy.lateCancelChargeBps }) : null;

  return (
    <ActivityScreen tone="kids" header={<ScreenHeader tone="kids" title={workshop.title} subtitle="Workshop seat" back="/app/kids/bookings" backLabel="Back to Kids bookings" />}>
      <Section title="Status" tone="kids">
        <SessionStatusCard session={session} now={now} tone="kids" />
      </Section>

      <FactList
        tone="kids"
        items={[
          { icon: User, label: "For", value: child.schoolClass ? `${child.displayName} · ${child.schoolClass}` : child.displayName },
          { icon: CalendarDays, label: "Days", value: formatDateRange(workshop.startDate, workshop.endDate) },
          { icon: MapPin, label: "Where", value: <span className="capitalize">{workshop.venueOrMode}</span> },
          { icon: Store, label: "With", value: `${vendor.name}, ${vendor.area}` },
        ]}
      />

      <Section title="Payment" tone="kids">
        <SessionPayment session={session} pricePaise={e.priceSnapshotPaise} now={now} tone="kids" />
      </Section>

      {cancel && (
        <div className="space-y-2">
          <CancelKidsButton
            kind="seat"
            id={e.id}
            label="Cancel seat"
            confirmText={
              cancel.chargedPaise > 0
                ? `Cancel this seat? The workshop starts within ${policy.workshopCancelHours} hours, so ${formatINR(cancel.chargedPaise)} is kept${cancel.refundPaise > 0 ? ` and ${formatINR(cancel.refundPaise)} comes back to you` : " and nothing is refunded"}.`
                : cancel.refundPaise > 0
                  ? `Cancel this seat? ${formatINR(cancel.refundPaise)} comes back to you.`
                  : "Cancel this workshop seat?"
            }
          />
          <p className="text-center text-ui-caption text-kids-muted">
            {!cancel.late
              ? `Free to cancel until ${kidsDateFmt.format(cancel.freeUntil)}, ${kidsTimeFmt.format(cancel.freeUntil)}.`
              : cancel.chargedPaise > 0
                ? `Free cancellation ended ${policy.workshopCancelHours} h before the first day. Cancelling now keeps ${formatINR(cancel.chargedPaise)}.`
                : "You can still cancel before the first day. Nothing is charged."}
          </p>
        </div>
      )}

      <Section title="Help" tone="kids">
        <ListGroup tone="kids" label="Help with this seat">
          <ListRow tone="kids" href={`/app/kids/providers/${vendor.slug}`} icon={Store} title={vendor.name} sub="See classes and workshops" />
          <ListRow tone="kids" href="/app/tickets" icon={LifeBuoy} title="Help and support" sub="Report a problem with this workshop" />
        </ListGroup>
      </Section>
    </ActivityScreen>
  );
}
