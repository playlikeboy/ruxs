import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CatalogScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <CatalogScreen tone="kids" header={<ScreenHeader tone="kids" title="Learning kits" back="/app/kids" backLabel="Back to Kids" />}>
      <SkeletonList variant="grid" count={4} tone="kids" label="Loading kits" />
    </CatalogScreen>
  );
}
