import { formatCompactCount, formatCompactINR } from "@/core/analytics";
import { formatINR } from "@/core/money";

export type ValueFormat = "inr" | "count";

export const fmtFull = (v: number, f: ValueFormat) => (f === "inr" ? formatINR(v) : v.toLocaleString("en-IN"));
export const fmtAxis = (v: number, f: ValueFormat) => (f === "inr" ? formatCompactINR(v) : formatCompactCount(v));
