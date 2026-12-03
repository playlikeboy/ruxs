"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCw } from "lucide-react";
import { reloadIfStaleDeploy } from "@/lib/stale-deploy";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { HubScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";

/** Keeps a failed store page inside the app shell (tabs stay) instead of the full-page global error. */
export default function StoreError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    if (reloadIfStaleDeploy(error)) return;
    console.error("RUXs Store error boundary caught:", error);
  }, [error]);

  return (
    <HubScreen tone="kids" header={<ScreenHeader title="RUXs Store" back="/app/kids/shop" backLabel="Back to the store" tone="kids" />}>
      <AppEmptyState
        tone="kids"
        kind="error"
        icon={AlertCircle}
        title="This page didn't load"
        body="Your bag is still saved on this device. Try again."
        action={
          <div className="flex flex-col items-center gap-2">
            <AppButton tone="kids" icon={RotateCw} onClick={() => retry()}>
              Try again
            </AppButton>
            <AppButtonLink tone="kids" variant="quiet" href="/app/kids/shop">
              Back to the store
            </AppButtonLink>
            {error.digest ? (
              <p className="text-ui-caption text-kids-muted">
                Reference: <span className="font-mono">{error.digest}</span>
              </p>
            ) : null}
          </div>
        }
      />
    </HubScreen>
  );
}
