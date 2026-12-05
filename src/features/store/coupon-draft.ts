import { rupeesToPaise } from "@/core/money";

/** The seller-portal coupon form as typed: numbers and dates are still text. */
export interface CouponDraft {
  id?: string;
  code: string;
  description: string;
  kind: "percent" | "flat";
  /** Percent as typed ("10") or rupees ("150"). */
  value: string;
  minOrder: string;
  maxDiscount: string;
  usageLimit: string;
  perUserLimit: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}


const RUPEES = /^\d+(\.\d{1,2})?$/;
const WHOLE = /^\d+$/;

/** What is wrong with the form as typed, or null. Checked before the server is asked. */
export function couponDraftProblem(d: CouponDraft, now: Date = new Date()): string | null {
  if (!/^[A-Z0-9][A-Z0-9_-]{2,23}$/.test(d.code)) return "Code: 3 to 24 letters, numbers, - or _, starting with a letter or number";
  const value = d.value.trim();
  if (d.kind === "percent") {
    if (!RUPEES.test(value) || !(Number(value) > 0)) return "Enter the percent off, like 10 or 12.5";
    if (Number(value) > 100) return "A percent discount can't be more than 100%";
  } else if (!RUPEES.test(value) || !(Number(value) > 0)) return "Enter the amount off in rupees, like 150";
  for (const [label, v] of [["Minimum order", d.minOrder], ["Most it can take off", d.kind === "percent" ? d.maxDiscount : ""]] as const) {
    if (v.trim() && !RUPEES.test(v.trim())) return `${label}: enter rupees like 499 or 499.50`;
  }
  const minOrder = rupeesToPaise(d.minOrder.trim() || "0");
  if (d.kind === "flat" && minOrder < rupeesToPaise(value)) {
    return `Set a minimum order of at least ₹${value}. Without it a smaller order would have all its items free.`;
  }
  if (d.kind === "percent" && Number(value) === 100 && !d.maxDiscount.trim()) return "100% off makes the items free. Add the most it can take off.";
  if (d.kind === "percent" && d.maxDiscount.trim() && rupeesToPaise(d.maxDiscount.trim()) <= 0) return "The most it can take off must be more than ₹0, or leave it blank";
  for (const [label, v] of [["Total uses allowed", d.usageLimit], ["Uses per household", d.perUserLimit]] as const) {
    if (v.trim() && (!WHOLE.test(v.trim()) || Number(v) < 1)) return `${label}: enter a whole number of 1 or more, or leave it blank`;
  }
  if (d.usageLimit.trim() && d.perUserLimit.trim() && Number(d.perUserLimit) > Number(d.usageLimit)) return "Uses per household can't be more than the total uses allowed";
  const starts = d.startsAt ? new Date(`${d.startsAt}:00+05:30`) : null;
  const ends = d.endsAt ? new Date(`${d.endsAt}:00+05:30`) : null;
  if ((starts && Number.isNaN(starts.getTime())) || (ends && Number.isNaN(ends.getTime()))) return "Enter a valid date and time";
  if (starts && ends && ends <= starts) return "The end must be after the start";
  if (ends && ends <= now && d.isActive && !d.id) return "The end is already in the past, so nobody could use this coupon";
  return null;
}
