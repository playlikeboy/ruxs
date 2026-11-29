import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SettingsScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <SettingsScreen
      header={<ScreenHeader size="large" title="Account" />}
      identity={
        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="h-12 w-12 animate-pulse rounded-full bg-sunken motion-reduce:animate-none" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/5 animate-pulse rounded-full bg-sunken motion-reduce:animate-none" />
            <div className="h-3 w-3/5 animate-pulse rounded-full bg-sunken motion-reduce:animate-none" />
          </div>
        </div>
      }
    >
      <SkeletonList variant="list" count={6} label="Loading your account" />
      <SkeletonList variant="list" count={3} label="Loading settings" />
    </SettingsScreen>
  );
}
