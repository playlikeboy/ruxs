import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CatalogScreen } from "@/components/app-ui/screen";
import { SkeletonList } from "@/components/app-ui/skeleton-list";

export default function Loading() {
  return (
    <CatalogScreen tone="kids" header={<ScreenHeader tone="kids" title="Workshops and camps" back="/app/kids" backLabel="Back to Kids" />}>
      <SkeletonList variant="rows" count={4} tone="kids" label="Loading workshops" />
    </CatalogScreen>
  );
}
