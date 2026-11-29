import { HubScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

/** Store pages loading: the header, a chip row and the age row, then the product grid. */
export default function StoreLoading() {
  return (
    <HubScreen tone="kids" header={<ScreenHeader size="large" title="RUXs Store" tone="kids" />}>
      <div className="space-y-3 animate-pulse motion-reduce:animate-none" aria-hidden="true">
        <div className="flex gap-2">
          <div className="h-11 w-16 rounded-full bg-kids-sunken" />
          <div className="h-11 w-36 rounded-full bg-kids-sunken" />
          <div className="h-11 w-32 rounded-full bg-kids-sunken" />
        </div>
        <div className="h-14 rounded-ui-kids bg-kids-sunken" />
      </div>
      <SkeletonList variant="grid" count={4} tone="kids" label="Loading the store" />
    </HubScreen>
  );
}
