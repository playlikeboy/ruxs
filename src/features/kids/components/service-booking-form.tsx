"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, UserPlus } from "lucide-react";
import { formatINR } from "@/core/money";
import { bookKidsServiceAction } from "../actions";
import { Section } from "@/components/app-ui/section";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { AppField, ChoiceCard, fieldDescribedBy, inputClass } from "@/components/app-ui/field";
import { Notice } from "@/components/app-ui/notice";
import { SummaryList } from "@/components/app-ui/fact-list";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { SlotCalendar, slotTimeFmt, type SlotDay } from "@/features/bookings/components/slot-calendar";

interface ChildOption {
  id: string;
  displayName: string;
  schoolClass: string | null;
  birthYear: number | null;
}

interface ServiceData {
  id: string;
  title: string;
  description: string | null;
  minAge: number;
  maxAge: number;
  suitableClasses: string[];
  durationMinutes: number;
  deliveryModes: string[];
  pricePaise: number;
  materialFeePolicy: string;
  materialFeePaise: number;
  vendor: {
    id: string;
    name: string;
    slug: string;
    area: string;
  };
  materials: Array<{
    id: string;
    name: string;
    description: string | null;
    pricePaise: number;
    policy: string;
  }>;
}

type Mode = "home" | "studio" | "online";

const MODE: Record<Mode, { title: string; sub: string }> = {
  studio: { title: "At the studio", sub: "You take your child to the class" },
  home: { title: "At your home", sub: "The teacher comes to you" },
  online: { title: "Online", sub: "A live video class" },
};

const ADDRESS_HINT = "Society, flat or house number, landmark";
const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/**
 * The Schedule part of a class page: who, where, when, then the price, with the
 * one primary action ("Request session") pinned in the StickyActionBar. The
 * teacher confirms the request; nothing is paid in the app.
 */
export function ServiceBookingForm({ service, childProfiles, calendar }: { service: ServiceData; childProfiles: ChildOption[]; calendar: SlotDay[] }) {
  const [selectedChildId, setSelectedChildId] = useState<string>(childProfiles[0]?.id || "");
  const [deliveryMode, setDeliveryMode] = useState<Mode>((service.deliveryModes[0] as Mode) || "studio");
  const [sessionDate, setSessionDate] = useState<string>(() => calendar.find((d) => d.slots.length > 0)?.date ?? calendar[0]?.date ?? "");
  const [slot, setSlot] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [includeMaterials, setIncludeMaterials] = useState(service.materialFeePolicy === "required");
  const paymentMode = "pay_at_session";

  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedNumber, setConfirmedNumber] = useState<string | null>(null);
  // One key per form: a retried submit (double tap, flaky network) returns the same booking.
  const [clientKey] = useState(() => `kbk-${crypto.randomUUID()}`);

  const materialFee =
    service.materialFeePolicy === "required"
      ? service.materialFeePaise
      : service.materialFeePolicy === "extra" && includeMaterials
        ? service.materialFeePaise
        : 0;
  const totalAmountPaise = service.pricePaise + materialFee;
  const noTimes = calendar.every((d) => d.slots.length === 0);
  const noChild = childProfiles.length === 0;

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChildId) {
      setError("Add your child before requesting a session.");
      return;
    }
    if (!slot) {
      setError("Pick a time for the session.");
      return;
    }

    setError(null);
    setIsPending(true);

    try {
      const res = await bookKidsServiceAction({
        serviceId: service.id,
        childId: selectedChildId,
        startsAt: slot,
        deliveryMode,
        address: deliveryMode === "home" ? address : undefined,
        includeMaterials,
        paymentMode,
        clientKey,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setConfirmedNumber(res.number);
      try {
        navigator.vibrate?.(40);
      } catch {}
    } catch {
      setError("Could not send the request. Check your connection and try again.");
    } finally {
      setIsPending(false);
    }
  };

  if (confirmedNumber && slot) {
    const at = new Date(slot);
    return (
      <div role="status" ref={revealOnMount} className="scroll-mt-20">
        <AppEmptyState
          tone="kids"
          framed
          icon={CheckCircle2}
          title="Request sent"
          body={`${dayFmt.format(at)} at ${slotTimeFmt.format(at).toLowerCase()} with ${service.vendor.name}. It shows as confirmed once they accept. Ref ${confirmedNumber}.`}
          action={
            <div className="flex flex-col items-center gap-2">
              <AppButtonLink tone="kids" href="/app/kids/bookings">
                View my bookings
              </AppButtonLink>
              <AppButtonLink tone="kids" variant="quiet" href="/app/kids/activities">
                Find another class
              </AppButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <form onSubmit={handleBooking} className="space-y-8" aria-label="Book a session">
      {error && (
        <div ref={revealOnMount} className="scroll-mt-20">
          <Notice kind="bad" title="Couldn't send the request">
            {error}
          </Notice>
        </div>
      )}

      <Section title="Who's going" tone="kids" href={noChild ? undefined : "/app/kids/children"} linkLabel="Manage">
        {noChild ? (
          <AppEmptyState
            tone="kids"
            framed
            size="compact"
            icon={UserPlus}
            title="Add your child first"
            body="We check the class fits their age."
            action={
              <AppButtonLink tone="kids" variant="secondary" href="/app/kids/children">
                Add a child
              </AppButtonLink>
            }
          />
        ) : (
          <fieldset className="space-y-2">
            <legend className="sr-only">Child</legend>
            {childProfiles.map((child) => (
              <ChoiceCard
                key={child.id}
                tone="kids"
                name="childId"
                value={child.id}
                title={child.displayName}
                sub={child.schoolClass ?? undefined}
                checked={selectedChildId === child.id}
                onChange={() => setSelectedChildId(child.id)}
              />
            ))}
          </fieldset>
        )}
      </Section>

      {service.deliveryModes.length > 0 && (
        <Section title="Where" tone="kids">
          <fieldset className="space-y-2">
            <legend className="sr-only">Where the session happens</legend>
            {service.deliveryModes.map((m) => {
              const mode = m as Mode;
              return (
                <ChoiceCard
                  key={mode}
                  tone="kids"
                  name="deliveryMode"
                  value={mode}
                  title={MODE[mode]?.title ?? mode}
                  sub={MODE[mode]?.sub}
                  checked={deliveryMode === mode}
                  onChange={() => setDeliveryMode(mode)}
                />
              );
            })}
          </fieldset>
          {deliveryMode === "home" && (
            <AppField tone="kids" label="Home address" htmlFor="kids-booking-address" hint={ADDRESS_HINT}>
              <input
                id="kids-booking-address"
                type="text"
                required
                maxLength={255}
                autoComplete="street-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                aria-describedby={fieldDescribedBy("kids-booking-address", { hint: ADDRESS_HINT })}
                className={inputClass("kids")}
              />
            </AppField>
          )}
        </Section>
      )}

      {noTimes ? (
        <Section title="When" tone="kids">
          <AppEmptyState tone="kids" framed size="compact" icon={CalendarClock} title="No free times yet" body="This teacher has no open times in the next two weeks. Check back soon." />
        </Section>
      ) : (
        <SlotCalendar
          tone="kids"
          calendar={calendar}
          date={sessionDate}
          slot={slot}
          onDate={(d) => {
            setSessionDate(d);
            setSlot(null);
          }}
          onSlot={setSlot}
        />
      )}

      {service.materialFeePolicy === "extra" && service.materialFeePaise > 0 && (
        <Section title="Materials" tone="kids">
          <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-ui-kids border border-kids-line bg-white px-4 py-3 transition-colors duration-150 hover:border-kids-ink/30 has-[:checked]:border-kids-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kids-ink">
            <input type="checkbox" checked={includeMaterials} onChange={(e) => setIncludeMaterials(e.target.checked)} className="h-5 w-5 shrink-0 accent-kids-ink focus-visible:outline-none" />
            <span className="min-w-0 flex-1">
              <span className="block text-ui-body font-semibold text-kids-ink">Add the materials kit</span>
              <span className="block text-ui-caption text-kids-muted">Set by the teacher</span>
            </span>
            <span className="shrink-0 text-ui-body font-semibold tabular-nums text-kids-ink">+{formatINR(service.materialFeePaise)}</span>
          </label>
        </Section>
      )}

      <Section title="Price" tone="kids">
        <SummaryList
          tone="kids"
          lines={[{ label: "Session fee", paise: service.pricePaise }, ...(materialFee > 0 ? [{ label: "Materials", paise: materialFee }] : [])]}
          totalLabel="Pay at the session"
          totalPaise={totalAmountPaise}
          note={
            service.materialFeePolicy === "required" && service.materialFeePaise > 0
              ? `Includes a ${formatINR(service.materialFeePaise)} materials fee set by the teacher. Nothing is paid in the app.`
              : "Nothing is paid in the app. You pay the teacher at the class."
          }
        />
      </Section>

      <StickyActionBar tone="kids">
        <ActionSummary tone="kids" caption={slot ? `${dayFmt.format(new Date(slot))}, ${slotTimeFmt.format(new Date(slot)).toLowerCase()}` : "Pick a time"} value={formatINR(totalAmountPaise)} />
        <AppButton tone="kids" type="submit" pending={isPending} disabled={noChild || !slot}>
          {isPending ? "Sending…" : "Request session"}
        </AppButton>
      </StickyActionBar>
    </form>
  );
}

/** The submit button sits at the bottom; bring the result (success or error) into view when it appears. */
function revealOnMount(el: HTMLDivElement | null) {
  el?.scrollIntoView({ block: "start" });
}
