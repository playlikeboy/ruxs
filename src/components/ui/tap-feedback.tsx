"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { setTapFeedback, tapFeedback, tapFeedbackEnabled } from "@/lib/tap-feedback";

const TARGET = 'a[href], button:not([disabled]), [role="button"], [role="radio"], [role="tab"], summary, input[type="checkbox"], input[type="radio"]';

/** Mount once per shell: gives every tappable control a light buzz and tick. */
export function TapFeedback() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return; // touch and pen only; desktop clicks stay silent
      const el = (e.target as Element | null)?.closest(TARGET);
      if (el && !el.closest("[data-no-feedback]")) tapFeedback();
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}

const noSubscribe = () => () => {};

/** On/off switch for tap sounds and vibration on this device. */
export function TapFeedbackSwitch({ appearance = "default" }: { appearance?: "default" | "row" } = {}) {
  const row = appearance === "row";
  const stored = useSyncExternalStore(noSubscribe, tapFeedbackEnabled, () => true);
  const [override, setOverride] = useState<boolean | null>(null);
  const on = override ?? stored;
  return (
    <label className={row ? "flex min-h-14 cursor-pointer items-center justify-between gap-3 py-3 text-ink" : "flex min-h-12 items-center justify-between gap-4 text-sm text-ink"}>
      <span className="min-w-0">
        <span className={row ? "block truncate text-ui-body font-semibold" : "block font-semibold"}>Tap sounds and vibration</span>
        <span className={row ? "block truncate text-ui-caption text-muted" : "block text-muted"}>{row ? "A soft tick and buzz on this device" : "A soft tick and buzz when you tap, on this device."}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => {
          setTapFeedback(e.target.checked);
          setOverride(e.target.checked);
          if (e.target.checked) tapFeedback();
        }}
        className={
          row
            ? "relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-line transition-colors duration-150 ease-ui before:absolute before:left-0.5 before:top-0.5 before:h-6 before:w-6 before:rounded-full before:bg-surface before:shadow-ui-raised before:transition-transform before:duration-150 before:ease-ui checked:bg-brand-deep checked:before:translate-x-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:before:transition-none"
            : "h-6 w-11 shrink-0 cursor-pointer accent-accent"
        }
      />
    </label>
  );
}
