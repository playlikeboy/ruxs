"use client";

import { useState } from "react";
import { QuantityStepper } from "@/components/app-ui/quantity-stepper";
import type { AppTone } from "@/components/app-ui/tone";

/** Showcase only: a stepper with local state. */
export function StepperDemo({ tone = "daily", start = 2 }: { tone?: AppTone; start?: number }) {
  const [n, setN] = useState(start);
  return <QuantityStepper value={Math.max(n, 0)} onChange={setN} label="Veg thali" tone={tone} />;
}
