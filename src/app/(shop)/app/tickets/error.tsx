"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButton } from "@/components/app-ui/button";
import { ScreenHeader } from "@/components/app-ui/screen-header";

/** Help and support failed to load: one message, retry, and the header's way back. */
export default function SegmentError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-dvh bg-app-surface">
      <ScreenHeader title="Help and support" back="/app/account" backLabel="Back to Account" />
      <div className="px-4 pt-4">
        <AppEmptyState
          kind="error"
          framed
          icon={TriangleAlert}
          title="This page didn't load"
          body="Check your connection and try again."
          action={
            <AppButton variant="secondary" icon={RotateCcw} onClick={() => retry()}>
              Try again
            </AppButton>
          }
        />
      </div>
    </div>
  );
}
