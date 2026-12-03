"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { reloadIfStaleDeploy } from "@/lib/stale-deploy";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { AppEmptyState } from "@/components/app-ui/empty-state";

/**
 * Catch-all for household screens without their own boundary (Explore, Bag,
 * Search, a category): stays inside the app shell so the tab bar still works.
 */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    if (reloadIfStaleDeploy(error)) return;
    console.error("Household app error boundary caught:", error);
  }, [error]);

  return (
    <div className="min-h-dvh bg-app-surface px-4 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <AppEmptyState
        kind="error"
        icon={TriangleAlert}
        title="This page didn't load"
        body="Check your connection and try again. Your bag is still saved on this device."
        action={
          <div className="flex flex-col items-center gap-2">
            <AppButton icon={RotateCcw} onClick={() => retry()}>
              Try again
            </AppButton>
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
