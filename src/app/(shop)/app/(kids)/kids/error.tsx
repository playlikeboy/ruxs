"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { ScreenHeader } from "@/components/app-ui/screen-header";

/** Any kids screen that fails to load: one message, retry, and a way back. */
export default function KidsError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-dvh bg-kids-cream">
      <ScreenHeader tone="kids" title="Kids" back="/app" backLabel="Back to Explore" />
      <div className="px-4 pt-4">
        <AppEmptyState
          tone="kids"
          kind="error"
          framed
          icon={TriangleAlert}
          title="This page didn't load"
          body="Check your connection and try again."
          action={
            <div className="flex flex-col items-center gap-2">
              <AppButton tone="kids" variant="secondary" icon={RotateCcw} onClick={() => retry()}>
                Try again
              </AppButton>
              <AppButtonLink tone="kids" variant="quiet" href="/app">
                Back to Explore
              </AppButtonLink>
            </div>
          }
        />
      </div>
    </div>
  );
}
