import type { Metadata } from "next";
import { ExportCsvLink } from "@/components/ui/export-csv-link";
import { KidsWorkspace } from "@/features/kids/components/kids-workspace";
import { KidsChildrenList } from "@/features/kids/components/kids-listings";
import { loadKidsWorkspace } from "@/features/kids/workspace-page";

export const metadata: Metadata = { title: "Children · Merchant Panel" };

export default async function KidsChildrenPage({ params }: { params: Promise<{ vendor: string }> }) {
  const { vendor: slug } = await params;
  const w = await loadKidsWorkspace(slug);
  return (
    <KidsWorkspace slug={slug} active="children" counts={w.counts} pendingReview={w.pendingReview}>
      <div className="flex flex-wrap items-center gap-2">
        <ExportCsvLink href={`/merchant-panel/${slug}/export/kids-bookings`} label="Export class bookings" />
        <ExportCsvLink href={`/merchant-panel/${slug}/export/kids-enrollments`} label="Export workshop enrollments" />
      </div>
      <KidsChildrenList slug={slug} bookings={w.bookings} enrollments={w.enrollments} />
    </KidsWorkspace>
  );
}
