"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { toggleStoreWishlist } from "@/features/store/actions";
import { actionClass, TONE } from "@/components/app-ui/tone";

/**
 * Saves a product to my wishlist. `variant="icon"` is the round heart on a
 * product card; `variant="label"` is the worded button on the product page.
 */
export function WishlistButton({
  productId,
  name,
  wishlisted,
  variant = "icon",
  refreshOnChange = false,
  className,
}: {
  productId: string;
  name: string;
  wishlisted: boolean;
  variant?: "icon" | "label";
  /** Reload server data after a change (the wishlist page drops removed products). */
  refreshOnChange?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(wishlisted);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      try {
        const res = await toggleStoreWishlist({ productId, on: next });
        if (!res.ok) {
          setOn(!next);
          toast.error(res.error);
          return;
        }
        setOn(res.wishlisted);
        if (variant === "label") toast.success(res.wishlisted ? "Saved to your wishlist" : "Removed from your wishlist");
        if (refreshOnChange) router.refresh();
      } catch {
        setOn(!next);
        toast.error("Could not update your wishlist. Check your connection and try again.");
      }
    });
  }

  const heart = <Heart className={cn("h-[22px] w-[22px] transition-colors duration-150", on ? "fill-accent text-accent" : TONE.kids.ink)} aria-hidden="true" />;

  if (variant === "label") {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        className={actionClass("kids", "secondary", className, "sm")}
      >
        {heart}
        {on ? "Saved" : "Save"}
        <span className="sr-only"> {name} to wishlist</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={on}
      aria-label={`Save ${name} to wishlist`}
      className={cn(
        "flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150",
        TONE.kids.hover,
        TONE.kids.focus,
        className
      )}
    >
      {heart}
    </button>
  );
}
