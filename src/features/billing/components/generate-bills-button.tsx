"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { generateMonthlyBillsAction } from "@/features/billing/actions";

export function GenerateBillsButton({
  slug,
  defaultPeriod,
  currentPeriod,
}: {
  slug: string;
  defaultPeriod: string;
  /** This IST month (YYYY-MM). A bill for it is only partial, so it needs a clear yes. */
  currentPeriod: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleGenerate = () => {
    const answer = window.prompt("Make bills for which month? (YYYY-MM)", defaultPeriod);
    if (answer === null) return;
    const period = answer.trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      toast.error("Type the month as YYYY-MM, for example 2026-10");
      return;
    }
    if (
      period === currentPeriod &&
      !window.confirm(
        "This month is not over yet. Each household gets one bill per month, so bills made now will miss the rest of this month's deliveries. Make them anyway?"
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await generateMonthlyBillsAction({ slug, period });
      if (!res.ok) {
        toast.error(res.error ?? "Could not make the bills");
      } else {
        const n = res.data?.created ?? 0;
        toast.success(n === 0 ? `No new bills for ${period}. Existing bills were kept.` : `Made ${n} bill${n === 1 ? "" : "s"} for ${period}`);
        router.refresh();
      }
    });
  };

  return (
    <button type="button" disabled={isPending} onClick={handleGenerate} className={buttonClass("secondary", "sm")}>
      {isPending ? "Generating…" : "Generate bills"}
    </button>
  );
}
