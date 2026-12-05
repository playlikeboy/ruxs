import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, Home, LifeBuoy, MapPin, Store, User, Video } from "lucide-react";
import { formatINR } from "@/core/money";
import { canTransition, isPrepaid, sessionState, type TimelineInput } from "@/core/session-lifecycle";
import { cancelPreview } from "@/core/session-money";
import { getMyKidsBooking } from "@/features/kids/queries";
import { getSessionPolicy } from "@/features/payouts/policy";
import { SessionPayment, SessionStatusCard } from "@/features/bookings/components/session-status";
import { CancelKidsButton } from "@/features/kids/components/cancel-kids-button";
import { kidsDateFmt, kidsTimeFmt } from "@/features/kids/components/booking-display";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ActivityScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { FactList } from "@/components/app-ui/fact-list";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";

export const metadata: Metadata = { title: "Class booking" };

const MODE: Record<string, string> = { home: "At your home", studio: "At the provider's place", online: "Online" };

export default async function KidsBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await getMyKidsBooking(id);
  if (!row) notFound();
  const { booking: b, service, child, vendor } = row;
  const now = new Date();
  const pricePaise = b.priceSnapshotPaise + b.materialFeeSnapshotPaise;
  const session: TimelineInput = { kind: "kids_booking", status: b.bookingStatus, startsAt: b.startsAt, endsAt: b.endsAt, heldUntil: b.heldUntil, confirmedAt: b.confirmedAt, cancelledBy: b.cancelledBy, paymentMode: b.paymentMode, paymentStatus: b.paymentStatus, collectedAt: b.collectedAt, refundPaise: b.refundPaise, createdAt: b.createdAt, closedAt: b.closedAt, cancelledAt: b.cancelledAt, cancelReason: b.cancellationReason };
  const state = sessionState(session, now);
  const cancellable = canTransition(session, "cancel", "household", now).ok;
  const policy = cancellable ? await getSessionPolicy() : null;
  const cancel = policy ? cancelPreview({ startsAt: b.startsAt, now, cutoffHours: vendor.cancelCutoffHours, prepaid: isPrepaid(session), pricePaise, lateCancelChargeBps: policy.lateCancelChargeBps }) : null;
  const ModeIcon = b.deliveryMode === "home" ? Home : b.deliveryMode === "online" ? Video : MapPin;
  const lines = b.materialFeeSnapshotPaise > 0 ? [{ label: "Class", paise: b.priceSnapshotPaise }, { label: "Materials", paise: b.materialFeeSnapshotPaise }] : [{ label: "Class", paise: pricePaise }];

  return (
    <ActivityScreen tone="kids" header={<ScreenHeader tone="kids" title={service?.title ?? "Class session"} subtitle={b.number} back="/app/kids/bookings" backLabel="Back to Kids bookings" />}>
      <Section title="Status" tone="kids">
        <SessionStatusCard session={session} now={now} tone="kids" />
      </Section>

      <FactList
        tone="kids"
        items={[
          { icon: User, label: "For", value: child.schoolClass ? `${child.displayName} · ${child.schoolClass}` : child.displayName },
          { icon: CalendarDays, label: "Day", value: kidsDateFmt.format(b.startsAt) },
          { icon: Clock, label: "Time", value: <span className="tabular-nums">{kidsTimeFmt.format(b.startsAt)} – {kidsTimeFmt.format(b.endsAt)}</span> },
          { icon: ModeIcon, label: "Where", value: b.deliveryMode === "home" && b.address ? b.address : (MODE[b.deliveryMode] ?? b.deliveryMode) },
          { icon: Store, label: "With", value: `${vendor.name}, ${vendor.area}` },
        ]}
      />

      <Section title="Payment" tone="kids">
        <SessionPayment session={session} pricePaise={pricePaise} lines={lines} now={now} tone="kids" />
      </Section>

      {cancellable && cancel && (
        <div className="space-y-2">
          <CancelKidsButton
            kind="class"
            id={b.id}
            label={state === "requested" ? "Withdraw request" : "Cancel booking"}
            confirmText={
              cancel.chargedPaise > 0
                ? `Cancel this class? It is inside the ${vendor.cancelCutoffHours}-hour window, so ${formatINR(cancel.chargedPaise)} is kept${cancel.refundPaise > 0 ? ` and ${formatINR(cancel.refundPaise)} comes back to you` : " and nothing is refunded"}.`
                : cancel.refundPaise > 0
                  ? `Cancel this class? ${formatINR(cancel.refundPaise)} comes back to you.`
                  : state === "requested"
                    ? "Withdraw this request?"
                    : "Cancel this class?"
            }
          />
          <p className="text-center text-ui-caption text-kids-muted">
            {!cancel.late
              ? `Free to cancel until ${kidsDateFmt.format(cancel.freeUntil)}, ${kidsTimeFmt.format(cancel.freeUntil)}.`
              : cancel.chargedPaise > 0
                ? `Free cancellation ended ${vendor.cancelCutoffHours} h before the class. Cancelling now keeps ${formatINR(cancel.chargedPaise)}.`
                : "You can still cancel. Nothing is charged."}
          </p>
        </div>
      )}

      <Section title="Help" tone="kids">
        <ListGroup tone="kids" label="Help with this booking">
          <ListRow tone="kids" href={`/app/kids/providers/${vendor.slug}`} icon={Store} title={vendor.name} sub="See classes and workshops" />
          <ListRow tone="kids" href="/app/tickets" icon={LifeBuoy} title="Help and support" sub="Report a problem with this class" />
        </ListGroup>
      </Section>
    </ActivityScreen>
  );
}
