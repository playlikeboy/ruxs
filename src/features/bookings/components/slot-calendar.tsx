"use client";

import { useMemo } from "react";
import { cn } from "@/components/ui/cn";
import { Section } from "@/components/app-ui/section";
import { TONE, type AppTone } from "@/components/app-ui/tone";

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" });
const numFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric" });
const monFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short" });
const longFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false });
export const slotTimeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

export type SlotDay = { date: string; slots: string[] };

/** Day strip plus morning/afternoon/evening times. Only real open slots are offered. */
export function SlotCalendar({
  calendar,
  date,
  slot,
  onDate,
  onSlot,
  tone = "daily",
}: {
  calendar: SlotDay[];
  date: string;
  slot: string | null;
  onDate: (date: string) => void;
  onSlot: (slot: string) => void;
  tone?: AppTone;
}) {
  const t = TONE[tone];
  const day = calendar.find((d) => d.date === date);
  const groups = useMemo(() => {
    const out: { label: string; slots: string[] }[] = [
      { label: "Morning", slots: [] },
      { label: "Afternoon", slots: [] },
      { label: "Evening", slots: [] },
    ];
    for (const s of day?.slots ?? []) {
      const hour = Number(hourFmt.format(new Date(s)));
      out[hour < 12 ? 0 : hour < 17 ? 1 : 2]!.slots.push(s);
    }
    return out.filter((g) => g.slots.length > 0);
  }, [day]);

  const tile = (on: boolean) => cn("border transition-colors duration-150", t.focus, on ? t.selected : cn(t.surface, t.border, t.ink, t.hoverBorder));

  return (
    <>
      <Section title="Pick a day" tone={tone}>
        <ul role="list" aria-label="Days" className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {calendar.map((d) => {
            const at = new Date(d.date + "T12:00:00+05:30");
            const active = d.date === date;
            const none = d.slots.length === 0;
            return (
              <li key={d.date} className="shrink-0">
                <button
                  type="button"
                  disabled={none}
                  onClick={() => onDate(d.date)}
                  aria-pressed={active}
                  aria-label={`${longFmt.format(at)}${none ? ", fully booked" : ""}`}
                  className={cn(
                    "flex w-16 flex-col items-center py-2",
                    tone === "kids" ? "rounded-ui-kids" : "rounded-ui-control",
                    none ? cn("border border-dashed", t.border, t.muted, "opacity-60") : tile(active)
                  )}
                >
                  <span className="text-ui-micro uppercase">{dayFmt.format(at)}</span>
                  <span className="text-ui-title font-bold tabular-nums">{numFmt.format(at)}</span>
                  <span className="text-ui-micro font-normal">{none ? "Full" : monFmt.format(at)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Pick a time" tone={tone}>
        {groups.length === 0 ? (
          <p className={cn("border p-4 text-ui-body", t.radius, t.surface, t.border, t.muted)}>No free times this day. Try another day.</p>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <p className={cn("text-ui-caption font-semibold", t.muted)}>{g.label}</p>
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {g.slots.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onSlot(s)}
                      aria-pressed={slot === s}
                      className={cn("min-h-11 text-ui-body font-semibold tabular-nums", tone === "kids" ? "rounded-full" : "rounded-ui-control", tile(slot === s))}
                    >
                      {slotTimeFmt.format(new Date(s)).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
