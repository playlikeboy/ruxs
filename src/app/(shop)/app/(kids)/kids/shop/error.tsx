"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { reloadIfStaleDeploy } from "@/lib/stale-deploy";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { StoreBar } from "@/features/store/components/store-bag-link";

/** Keeps a failed store page inside the Kids shell (tabs and store bar stay) instead of the full-page global error. */
export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (reloadIfStaleDeploy(error)) return;
    console.error("RUXs Store error boundary caught:", error);
  }, [error]);

  return (
    <>
      <StoreBar title="RUXs Store" back="/app/kids/shop" backLabel="Back to the store" />
      <AppEmptyState
        tone="kids"
        kind="error"
        icon={AlertCircle}
        className="pt-12"
        title="This page didn't load"
        body="Your bag is still saved on this device. Try again."
        action={
          <div className="flex flex-col items-center gap-2">
            <button type="button" onClick={() => reset()} className={actionClass("kids")}>
              Try again
            </button>
            <Link href="/app/kids/shop" className="inline-flex min-h-11 items-center text-[15px] font-semibold text-accent hover:underline">
              Back to the store
            </Link>
            {error.digest ? <p className="text-[13px] text-kids-ink/75">Reference: <span className="font-mono">{error.digest}</span></p> : null}
          </div>
        }
      />
    </>
  );
}
