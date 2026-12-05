"use client";

import { useEffect } from "react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { reloadIfStaleDeploy } from "@/lib/stale-deploy";

/** Keeps a failed vendor page inside the console, with a way back to the list. */
export default function VendorError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (reloadIfStaleDeploy(error)) return;
    console.error("Vendor page error:", error);
  }, [error]);

  return (
    <div role="alert" className="mx-4 my-8 max-w-md space-y-4 rounded-card border border-line bg-surface p-6 sm:mx-auto">
      <div>
        <h2 className="text-base font-semibold text-ink">This vendor could not be loaded</h2>
        <p className="mt-1 text-sm text-muted">Nothing was changed. Try again; if it keeps failing, open another section of the store or go back to the list.</p>
      </div>
      {error.digest ? (
        <p className="text-xs text-muted">
          Reference: <span className="font-mono">{error.digest}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => reset()} className={buttonClass("primary", "md")}>
          Try again
        </button>
        <Link href="/admin/vendors" className={buttonClass("secondary", "md")}>
          All vendors
        </Link>
      </div>
    </div>
  );
}
