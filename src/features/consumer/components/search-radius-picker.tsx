"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Radar } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "@/components/app-ui/tone";
import { searchRadiusOptions } from "@/core/geo";
import { saveSearchRadius } from "@/features/consumer/actions";

/**
 * The search radius as a filter chip: "Within 10 km". A native select under the
 * chip opens the system picker. Lets a household widen or narrow how far the app
 * looks for stores and classes.
 */
export function SearchRadiusPicker({ km, tone = "daily", className = "" }: { km: number; tone?: AppTone; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = TONE[tone];

  function change(next: number) {
    startTransition(async () => {
      const res = await saveSearchRadius({ km: next });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <label
      className={cn(
        "relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border pl-4 pr-9 text-ui-body font-semibold transition-colors duration-150",
        t.surface,
        t.border,
        t.ink,
        t.hoverBorder,
        tone === "kids" ? "has-[:focus-visible]:outline-kids-ink" : "has-[:focus-visible]:outline-accent",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
        pending && "opacity-60",
        className
      )}
    >
      <Radar className={cn("h-4 w-4 shrink-0", pending && "animate-pulse motion-reduce:animate-none")} aria-hidden="true" />
      {/* The visible chip text matches ChipLinks (15px); the native select sits
          invisibly on top at 16px so iOS does not zoom when it opens. */}
      <span aria-hidden="true" className="whitespace-nowrap tabular-nums">
        Within {km} km
      </span>
      <span className="sr-only">Search radius</span>
      <select
        value={km}
        disabled={pending}
        onChange={(e) => change(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full bg-transparent text-ui-input opacity-0 outline-none"
      >
        {searchRadiusOptions(km).map((option) => (
          <option key={option} value={option}>
            Within {option} km
          </option>
        ))}
      </select>
      <ChevronDown className={cn("pointer-events-none absolute right-3 h-4 w-4", t.muted)} aria-hidden="true" />
    </label>
  );
}
