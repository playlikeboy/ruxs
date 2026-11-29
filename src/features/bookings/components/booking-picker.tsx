"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AppButton } from "@/components/app-ui/button";
import { AppField, ChoiceCard, inputClass } from "@/components/app-ui/field";
import { SummaryList } from "@/components/app-ui/fact-list";
import { Section } from "@/components/app-ui/section";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { formatINR } from "@/core/money";
import { bookSession } from "@/features/bookings/actions";
import { startBookingPayment } from "@/features/payments/actions";
import { useRazorpay } from "@/features/payments/components/use-razorpay";
import { SlotCalendar, slotTimeFmt } from "./slot-calendar";

const slotDayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

const MODE_META: Record<string, { label: string }> = {
  home: { label: "Home visit" },
  studio: { label: "At gym / clinic" },
  online: { label: "Online" },
};

/**
 * The booking checkout steps after "What": when (day and time), where (mode),
 * how to pay, an optional note, the summary, and the one "Book" button.
 */
export function BookingPicker({
  serviceId,
  pricePaise,
  modes,
  calendar,
  hasProfile,
  onlineEnabled,
  studioAddress,
  homeAddress,
}: {
  serviceId: string;
  pricePaise: number;
  modes: string[];
  calendar: { date: string; slots: string[] }[];
  hasProfile: boolean;
  onlineEnabled: boolean;
  studioAddress: string;
  /** The household's saved address, shown under "Home visit". */
  homeAddress?: string | null;
}) {
  const router = useRouter();
  const firstOpen = calendar.find((d) => d.slots.length > 0)?.date ?? calendar[0]?.date ?? "";
  const [date, setDate] = useState(firstOpen);
  const [slot, setSlot] = useState<string | null>(null);
  const [mode, setMode] = useState(modes[0] ?? "home");
  const [paymentMode, setPaymentMode] = useState<"online" | "pay_at_session">(onlineEnabled ? "online" : "pay_at_session");
  const [notes, setNotes] = useState("");
  const [clientKey] = useState(() => crypto.randomUUID());
  const [pending, startTransition] = useTransition();
  const { pay, busy } = useRazorpay();
  function submit() {
    if (!slot) return;
    if (!hasProfile) {
      router.push(`/app/account?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    startTransition(async () => {
      const res = await bookSession({ clientKey, serviceId, startsAt: slot, mode, paymentMode, notes: notes || undefined });
      if (!res.ok) {
        toast.error(res.error);
        router.refresh();
        return;
      }
      if (paymentMode === "online") {
        const start = await startBookingPayment({ bookingId: res.bookingId });
        if (start.ok) {
          const outcome = await pay(start.checkout);
          if (outcome.status === "paid") toast.success("Session booked and paid");
          else if (outcome.status === "failed") toast.error(outcome.error);
          else toast("Slot held for 15 minutes. Pay from your booking to confirm.");
        } else toast.error(start.error);
      } else {
        toast.success("Session booked");
      }
      router.push(`/app/bookings/${res.bookingId}`);
    });
  }

  const payOptions = [
    ...(onlineEnabled ? [{ id: "online" as const, title: "Pay online now", text: "UPI or card, secured by Razorpay" }] : []),
    { id: "pay_at_session" as const, title: "Pay at the session", text: "Cash or UPI to the provider" },
  ];
  const when = slot ? `${slotDayFmt.format(new Date(slot))}, ${slotTimeFmt.format(new Date(slot)).toLowerCase()}` : "Pick a time";
  const working = pending || busy;

  return (
    <>
      <SlotCalendar
        calendar={calendar}
        date={date}
        slot={slot}
        onDate={(d) => {
          setDate(d);
          setSlot(null);
        }}
        onSlot={setSlot}
      />

      {modes.length > 0 && (
        <Section title="Where">
          <fieldset className="space-y-2">
            <legend className="sr-only">Where the session happens</legend>
            {modes.map((m) => (
              <ChoiceCard
                key={m}
                name="booking-mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
                title={(MODE_META[m] ?? MODE_META.home!).label}
                sub={m === "home" ? (homeAddress ?? "They come to your address") : m === "studio" ? studioAddress : "Video call link from the provider"}
              />
            ))}
          </fieldset>
        </Section>
      )}

      <Section title="How to pay">
        <fieldset className="space-y-2">
          <legend className="sr-only">Payment</legend>
          {payOptions.map((o) => (
            <ChoiceCard key={o.id} name="booking-pay" value={o.id} checked={paymentMode === o.id} onChange={() => setPaymentMode(o.id)} title={o.title} sub={o.text} />
          ))}
        </fieldset>
      </Section>

      <Section title="Notes" hideTitle>
        <AppField label="Notes for the provider" htmlFor="booking-notes" optional hint="Goals, injuries or anything they should know.">
          <textarea
            id="booking-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            rows={3}
            aria-describedby="booking-notes-hint"
            className={inputClass("daily", "resize-none")}
          />
        </AppField>
      </Section>

      <Section title="Summary">
        <SummaryList lines={[{ label: "1 session", paise: pricePaise }]} totalPaise={pricePaise} note={paymentMode === "online" ? "Paid now, before the booking is confirmed." : "Paid to the provider at the session."} />
      </Section>

      <StickyActionBar>
        <ActionSummary caption={when} value={formatINR(pricePaise)} />
        <AppButton pending={working} disabled={!slot} onClick={submit}>
          {hasProfile ? "Book" : "Add address"}
        </AppButton>
      </StickyActionBar>
    </>
  );
}
