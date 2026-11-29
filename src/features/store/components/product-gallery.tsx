"use client";

import { useRef, useState } from "react";
import { CoverArt } from "@/components/ui/cover-art";
import { cn } from "@/components/ui/cn";
import { TONE } from "@/components/app-ui/tone";
import { storeCoverTheme } from "@/features/store/cover";

const t = TONE.kids;

/**
 * The product's photos, made to fill MediaHero's 16:10 media slot: one photo
 * per swipe (scroll snap, no JS needed to scroll), contained on white so no
 * part of the product is cropped. With more than one photo, small round
 * buttons under the hero jump to each one. Falls back to the drawn kits art.
 */
export function ProductGallery({ images, name, category }: { images: string[]; name: string; /** Category id, for the drawn art when there is no photo. */ category?: string }) {
  const [active, setActive] = useState(0);
  const scroller = useRef<HTMLUListElement>(null);

  if (images.length === 0) return <CoverArt theme={storeCoverTheme(category, name)} className="h-full w-full" />;

  function go(i: number) {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setActive(i);
  }

  return (
    <div className="relative h-full w-full bg-white">
      <ul
        ref={scroller}
        aria-label={`Photos of ${name}`}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (i !== active) setActive(i);
        }}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, i) => (
          <li key={src} className="h-full w-full shrink-0 snap-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded image host */}
            <img
              src={src}
              alt={images.length > 1 ? `${name}, photo ${i + 1} of ${images.length}` : name}
              loading={i === 0 ? "eager" : "lazy"}
              className="h-full w-full object-contain"
            />
          </li>
        ))}
      </ul>
      {images.length > 1 && (
        <div className="absolute inset-x-0 bottom-1 flex justify-center">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show photo ${i + 1} of ${images.length}`}
              aria-pressed={i === active}
              className={cn("flex h-11 w-7 items-center justify-center rounded-full", t.focus)}
            >
              <span aria-hidden="true" className={cn("h-2 rounded-full transition-[width,background-color] duration-150 ease-ui", i === active ? "w-4 bg-kids-ink" : "w-2 bg-kids-ink/30")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
