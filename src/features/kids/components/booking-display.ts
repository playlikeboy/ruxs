/**
 * Display helpers for a household's kids bookings and workshop seats, shared by
 * the Kids hub ("next up" row) and the Bookings screen. Plain functions with no
 * directive so both Server and Client Components can call them. Labels come from
 * core/kids/booking-status; this file only picks a Pill tone and formats dates.
 */
import type { PillTone } from "@/components/app-ui/pill";

// Fixed locale and zone so server and browser render the same text (no hydration mismatch).
export const kidsDateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export const kidsTimeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const keyFmt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" });

/** YYYY-MM-DD in IST for a moment. */
export function istDateKey(at: Date): string {
  return keyFmt.format(at);
}

/** Noon IST on a YYYY-MM-DD date, so formatting never slips a day. */
export function istNoon(date: string): Date {
  return new Date(`${date}T12:00:00+05:30`);
}

/** "Today", "Tomorrow", or "Sat, 6 Dec" for a YYYY-MM-DD key. */
export function dayHeading(key: string, todayKey: string): string {
  if (key === todayKey) return "Today";
  const tomorrow = istDateKey(new Date(istNoon(todayKey).getTime() + 86_400_000));
  if (key === tomorrow) return "Tomorrow";
  const at = istNoon(key);
  return Number.isNaN(at.getTime()) ? key : kidsDateFmt.format(at);
}

/** Class booking status as a Pill tone: good once confirmed or done, warn while waiting, bad when cancelled. */
export function classStatusTone(status: string, startsAt: Date): PillTone {
  if (status === "confirmed" || status === "completed") return "good";
  if (status === "cancelled" || status === "no_show") return "bad";
  if (status === "held") return startsAt > new Date() ? "warn" : "neutral";
  return "neutral";
}

export function seatStatusTone(status: string): PillTone {
  if (status === "confirmed" || status === "completed") return "good";
  if (status === "cancelled") return "bad";
  if (status === "pending") return "warn";
  return "neutral";
}

export function seatStatusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/** "Sat, 6 Dec" for one day, "6 Dec – 8 Dec" for a range. Falls back to the raw text. */
export function formatDateRange(start: string, end: string): string {
  const s = istNoon(start);
  if (Number.isNaN(s.getTime())) return start === end ? start : `${start} – ${end}`;
  if (!end || start === end) return kidsDateFmt.format(s);
  const e = istNoon(end);
  if (Number.isNaN(e.getTime())) return kidsDateFmt.format(s);
  const short = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return `${short.format(s)} – ${short.format(e)}`;
}
