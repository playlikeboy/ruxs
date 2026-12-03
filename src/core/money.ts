/**
 * Money calculations in RUXs are strictly in integer paise.
 * Never store or compute balances with floating point numbers.
 */

/**
 * Formats integer paise into an Indian Rupee string (e.g. ₹1,23,450 or ₹90.50).
 */
export function formatINR(paise: number): string {
  const isNegative = paise < 0;
  // Rounded so a stray fraction can never print as "₹1.0.5".
  const absPaise = Math.round(Math.abs(paise));
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;

  const formattedRupees = new Intl.NumberFormat("en-IN").format(rupees);
  const prefix = isNegative ? "-₹" : "₹";

  if (remPaise === 0) {
    return `${prefix}${formattedRupees}`;
  }

  const paddedPaise = remPaise.toString().padStart(2, "0");
  return `${prefix}${formattedRupees}.${paddedPaise}`;
}

/**
 * Converts a rupee number or string into integer paise safely.
 */
export function rupeesToPaise(rupees: number | string): number {
  if (typeof rupees === "string") return rupeeStringToPaise(rupees);
  // NaN and ±Infinity never become money.
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/**
 * Parses typed rupees ("1,250.50", "₹90", "-12.5") with integer maths only.
 * parseFloat would read "1,250" as 1 and "12abc" as 12, silently turning a
 * typo into the wrong price, so anything that is not a plain amount is 0.
 * Extra decimals round half up at the paisa ("1.005" → 101).
 */
function rupeeStringToPaise(input: string): number {
  const m = /^([+-])?(\d*)(?:\.(\d*))?$/.exec(input.replace(/[₹,\s]/g, ""));
  if (!m || (!m[2] && !m[3])) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  const frac = (m[3] ?? "").padEnd(3, "0");
  const paise = Number(m[2] || "0") * 100 + Number(frac.slice(0, 2)) + (Number(frac[2]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(paise)) return 0;
  return paise === 0 ? 0 : sign * paise;
}

/**
 * Converts integer paise to rupees (for display or UPI query string).
 */
export function paiseToRupees(paise: number): number {
  return paise / 100;
}
