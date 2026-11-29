"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Star } from "lucide-react";
import { AppButton } from "@/components/app-ui/button";
import { inputClass } from "@/components/app-ui/field";
import { Pill } from "@/components/app-ui/pill";
import { saveMyReview } from "@/features/reviews/actions";

const WORDS = ["", "Poor", "Okay", "Good", "Very good", "Excellent"];

export function ReviewForm({ vendorSlug, initialRating, initialComment }: { vendorSlug: string; initialRating?: number; initialComment?: string | null }) {
  const router = useRouter();
  const [rating, setRating] = useState(initialRating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(initialComment ?? "");
  const [pending, startTransition] = useTransition();
  const shown = hover || rating;

  if (initialRating) {
    return (
      <div className="rounded-ui-card border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-ui-body font-semibold text-ink">Your rating</p>
          <Pill tone="good" icon={Check}>
            Rated
          </Pill>
        </div>
        <div className="mt-2 flex items-center gap-1" role="img" aria-label={`${initialRating} out of 5 stars`}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className={"h-5 w-5 " + (i <= initialRating ? "fill-[#E8A33D] text-[#E8A33D]" : "fill-line text-line")} aria-hidden="true" />
          ))}
          <span className="ml-2 text-ui-body font-semibold text-ink">{WORDS[initialRating]}</span>
        </div>
        {initialComment && <p className="mt-2 text-ui-body text-ink">&ldquo;{initialComment}&rdquo;</p>}
        <p className="mt-2 text-ui-caption text-muted">Each customer can rate a store once. Thanks for your feedback.</p>
      </div>
    );
  }

  return (
    <form
      aria-labelledby="rate-store-title"
      className="space-y-3 rounded-ui-card border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!rating) {
          toast.error("Tap the stars to rate");
          return;
        }
        startTransition(async () => {
          const res = await saveMyReview({ vendorSlug, rating, comment: comment || undefined });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Thanks for rating");
            router.refresh();
          }
        });
      }}
    >
      <p id="rate-store-title" className="text-ui-body font-semibold text-ink">
        Rate this store
      </p>
      <div className="-ml-1.5 flex items-center" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={rating === i}
            aria-label={`${i} star${i > 1 ? "s" : ""}`}
            onClick={() => setRating(i)}
            onMouseEnter={() => setHover(i)}
            className="flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 active:scale-90 motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Star className={"h-7 w-7 " + (i <= shown ? "fill-[#E8A33D] text-[#E8A33D]" : "text-muted/50")} aria-hidden="true" />
          </button>
        ))}
        <span className="ml-2 text-ui-caption font-semibold text-muted" aria-live="polite">
          {WORDS[shown]}
        </span>
      </div>
      <label htmlFor="review-comment" className="sr-only">
        Your review (optional)
      </label>
      <textarea
        id="review-comment"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder="What did you like? Taste, punctuality, packing (optional)"
        className={inputClass("daily", "resize-none")}
      />
      <AppButton type="submit" variant="secondary" block pending={pending}>
        Post review
      </AppButton>
    </form>
  );
}
