"use client";

import { useState, useTransition } from "react";
import { ChevronDown, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { AppButton } from "@/components/app-ui/button";
import { Avatar } from "@/components/app-ui/thumb";
import { Stars } from "./rating-badge";
import { ReplyForm } from "./moderation-buttons";
import { fetchStoreReviewsPage } from "@/features/reviews/actions";
import { ReportReviewButton } from "@/features/support/components/report-button";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export interface ReviewItem {
  id: string;
  author: string;
  rating: number;
  comment: string | null;
  reply: string | null;
  repliedAt?: Date | string | null;
  updatedAt: Date | string;
}

export function ReviewList({
  reviews: initialReviews,
  storeName,
  vendorId,
  vendorSlug,
  total,
  canReply = false,
  pageSize = 10,
}: {
  reviews: ReviewItem[];
  storeName: string;
  vendorId?: string;
  vendorSlug?: string;
  total?: number;
  canReply?: boolean;
  pageSize?: number;
}) {
  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews);
  const [page, setPage] = useState(1);
  const [pending, startTransition] = useTransition();

  const totalCount = total ?? initialReviews.length;
  const hasMore = vendorId != null && reviews.length < totalCount;

  if (reviews.length === 0) {
    return <p className="rounded-ui-card border border-line bg-surface p-4 text-ui-body text-muted">No reviews yet. Be the first to rate.</p>;
  }

  const handleLoadMore = () => {
    if (!vendorId || pending) return;
    const nextPage = page + 1;
    startTransition(async () => {
      try {
        const res = await fetchStoreReviewsPage(vendorId, nextPage, pageSize);
        setReviews((prev) => [...prev, ...res.reviews]);
        setPage(nextPage);
      } catch {
        toast.error("Could not load more reviews. Please try again.");
      }
    });
  };

  return (
    <div>
      <ul role="list" className="divide-y divide-line">
        {reviews.map((r) => (
          <li key={r.id} className="py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={r.author} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-ui-body font-semibold text-ink">{r.author}</p>
                  <p className="text-ui-caption text-muted">{dateFmt.format(new Date(r.updatedAt))}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Stars value={r.rating} />
                <ReportReviewButton reviewId={r.id} vendorId={vendorId} vendorName={storeName} />
              </div>
            </div>
            {r.comment && <p className="mt-2 text-ui-body text-ink">{r.comment}</p>}
            {r.reply && (
              <div className="mt-3 rounded-ui-control bg-sunken px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 text-ui-caption font-semibold text-ink">
                    <MessageSquare className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    Reply from {storeName}
                  </p>
                  {r.repliedAt && (
                    <span className="shrink-0 text-ui-caption text-muted">
                      {dateFmt.format(new Date(r.repliedAt))}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-ui-body text-ink">{r.reply}</p>
              </div>
            )}
            {canReply && vendorSlug && (
              <div className="mt-2">
                <ReplyForm
                  slug={vendorSlug}
                  reviewId={r.id}
                  initial={r.reply}
                  onSuccess={(newReply) => {
                    setReviews((prev) =>
                      prev.map((item) =>
                        item.id === r.id
                          ? { ...item, reply: newReply, repliedAt: newReply ? new Date() : null }
                          : item
                      )
                    );
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>

      {hasMore && (
        <div className="mt-2 flex flex-col items-center gap-2 border-t border-line pt-4">
          <p className="text-ui-caption text-muted tabular-nums" aria-live="polite">
            Showing {reviews.length} of {totalCount} reviews
          </p>
          <AppButton variant="secondary" size="sm" icon={ChevronDown} pending={pending} onClick={handleLoadMore}>
            Load more reviews
          </AppButton>
        </div>
      )}

      {!hasMore && totalCount > pageSize && (
        <p className="mt-2 border-t border-line pt-3 text-center text-ui-caption text-muted">
          All {totalCount} reviews loaded
        </p>
      )}
    </div>
  );
}
