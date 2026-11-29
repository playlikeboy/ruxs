"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PenLine, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { Pill, type PillTone } from "@/components/app-ui/pill";
import { submitStoreReview } from "@/features/store/actions";
import type { MyStoreProductState, StoreReviewStatus } from "@/features/store/types";
import { actionClass } from "@/components/app-ui/tone";
import { inputClass } from "@/components/app-ui/field";
import { StoreStars } from "./store-rating";

const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

const STATUS: Record<StoreReviewStatus, { label: string; tone: PillTone; text: string }> = {
  pending: { label: "Waiting for approval", tone: "warn", text: "RUXs checks each review before it shows here." },
  published: { label: "Published", tone: "good", text: "Your review is shown on this page." },
  hidden: { label: "Not shown", tone: "neutral", text: "Not shown on the page. You can edit and send it again." },
};

const kidsPrimaryButton = actionClass("kids", "primary");
const kidsSecondaryButton = actionClass("kids", "secondary");

const CARD = "rounded-ui-kids border border-kids-line bg-white p-4";

/**
 * "Write a review" for a household that has a delivered order with this
 * product, and "your review" (with its moderation status) once sent.
 */
export function ReviewForm({ productId, canReview, myReview }: { productId: string; canReview: boolean; myReview: MyStoreProductState["myReview"] }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(myReview?.rating ?? 0);
  const [title, setTitle] = useState(myReview?.title ?? "");
  const [body, setBody] = useState(myReview?.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!canReview && !myReview) return null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) {
      setError("Pick a star rating");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const res = await submitStoreReview({ productId, rating, title: title.trim(), body: body.trim() });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setOpen(false);
        toast.success(res.status === "published" ? "Review published" : "Thanks. Your review shows here once RUXs has checked it.");
        router.refresh();
      } catch {
        setError("Could not send your review. Check your connection and try again.");
      }
    });
  }

  if (!open) {
    if (myReview) {
      const s = STATUS[myReview.status];
      return (
        <div className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-ui-body font-semibold text-kids-ink">Your review</p>
            <Pill tone={s.tone}>{s.label}</Pill>
          </div>
          <p className="mt-1.5 flex items-center gap-2">
            <StoreStars value={myReview.rating} />
            <span className="sr-only">{myReview.rating} out of 5</span>
            {myReview.title && <span className="min-w-0 truncate text-ui-body font-semibold">{myReview.title}</span>}
          </p>
          {myReview.body && <p className="mt-1 whitespace-pre-line text-ui-body text-kids-ink">{myReview.body}</p>}
          <p className="mt-2 text-ui-caption text-kids-muted">{s.text}</p>
          <button type="button" onClick={() => setOpen(true)} className={actionClass("kids", "secondary", "mt-3", "sm")}>
            <PenLine className="h-5 w-5" aria-hidden="true" /> Edit review
          </button>
        </div>
      );
    }
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${kidsSecondaryButton} w-full`}>
        <PenLine className="h-5 w-5" aria-hidden="true" /> Write a review
      </button>
    );
  }

  return (
    <form onSubmit={submit} className={CARD} noValidate>
      <fieldset>
        <legend className="text-ui-body font-semibold text-kids-ink">Your rating</legend>
        <div className="mt-1 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kids-ink"
            >
              <input
                type="radio"
                name={`${id}-rating`}
                value={n}
                checked={rating === n}
                onChange={() => {
                  setRating(n);
                  setError(null);
                }}
                className="sr-only"
              />
              <Star className={cn("h-7 w-7 transition-colors", n <= rating ? "fill-warn text-warn" : "text-kids-ink/30")} aria-hidden="true" />
              <span className="sr-only">
                {n} {n === 1 ? "star" : "stars"}, {RATING_WORDS[n]}
              </span>
            </label>
          ))}
          <span className="ml-1 text-ui-body text-kids-muted" aria-hidden="true">
            {RATING_WORDS[rating]}
          </span>
        </div>
      </fieldset>

      <label htmlFor={`${id}-title`} className="mt-4 block text-ui-body font-semibold text-kids-ink">
        Headline <span className="font-normal text-kids-muted">(optional)</span>
      </label>
      <input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className={inputClass("kids", "mt-1.5")} />

      <label htmlFor={`${id}-body`} className="mt-4 block text-ui-body font-semibold text-kids-ink">
        Your review <span className="font-normal text-kids-muted">(optional)</span>
      </label>
      <textarea
        id={`${id}-body`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={1500}
        rows={4}
        placeholder="What did your child make of it?"
        className={inputClass("kids", "mt-1.5")}
      />

      {error && (
        <p role="alert" className="mt-2 text-ui-caption font-medium text-bad">
          {error}
        </p>
      )}
      <p className="mt-2 text-ui-caption text-kids-muted">Your first name is shown with the review. RUXs checks each review before it appears.</p>
      <div className="mt-4 flex gap-3">
        <button type="button" onClick={() => setOpen(false)} disabled={pending} className={`${kidsSecondaryButton} flex-1`}>
          Cancel
        </button>
        <button type="submit" disabled={pending} aria-busy={pending} className={`${kidsPrimaryButton} flex-1 disabled:opacity-60`}>
          {pending ? "Sending…" : myReview ? "Update review" : "Send review"}
        </button>
      </div>
    </form>
  );
}
