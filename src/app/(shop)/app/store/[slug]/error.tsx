"use client";

import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { reloadIfStaleDeploy } from "@/lib/stale-deploy";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ScreenHeader } from "@/components/app-ui/screen-header";

/** Keeps a failed store, plan or booking screen inside the app shell (tabs stay) with a way back. */
export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (reloadIfStaleDeploy(error)) return;
    console.error("Store page error boundary caught:", error);
  }, [error]);

  return (
    <div className="min-h-dvh bg-app-surface">
      <ScreenHeader title="Store" back="/app" backLabel="Back to Explore" />
      <AppEmptyState
        kind="error"
        icon={AlertCircle}
        title="This store didn't load"
        body="Your bag is still saved on this device. Try again."
        action={
          <div className="flex flex-col items-center gap-2">
            <AppButton onClick={() => reset()}>Try again</AppButton>
            <AppButtonLink variant="quiet" href="/app">
              Back to Explore
            </AppButtonLink>
            {error.digest ? (
              <p className="text-ui-caption text-muted">
                Reference: <span className="font-mono">{error.digest}</span>
              </p>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
