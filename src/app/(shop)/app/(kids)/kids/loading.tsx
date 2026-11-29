import { ScreenHeader } from "@/components/app-ui/screen-header";
import { HubScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Kids hub: header, search, ages, then a rail and row cards. */
export default function KidsLoading() {
  return (
    <HubScreen tone="kids" header={<ScreenHeader tone="kids" title="Kids" back="/app" backLabel="Back to Explore" />}>
      <div className="h-12 rounded-full bg-kids-sunken" aria-hidden="true" />
      <div className="grid grid-cols-4 gap-2" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-12 rounded-ui-kids bg-kids-sunken" />
        ))}
      </div>
      <SkeletonList variant="rail" count={3} tone="kids" label="Loading topics" />
      <SkeletonList variant="rows" count={3} tone="kids" label="Loading classes" />
    </HubScreen>
  );
}
