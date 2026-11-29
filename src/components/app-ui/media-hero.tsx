import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * The top of a Detail screen: edge-to-edge 16:10 image (or cover art), then the
 * title block — one pill, the title, one meta line, the price. Sits inside the
 * 16px gutter and bleeds the media to the screen edges.
 */
export function MediaHero({
  image,
  cover,
  imageAlt = "",
  pill,
  title,
  meta,
  price,
  tone = "daily",
  className,
}: {
  image?: string | null;
  cover?: ReactNode;
  imageAlt?: string;
  pill?: ReactNode;
  title: string;
  meta?: ReactNode;
  price?: ReactNode;
  tone?: AppTone;
  className?: string;
}) {
  const t = TONE[tone];
  return (
    <div className={cn("space-y-4", className)}>
      <div className={cn("-mx-4 aspect-[16/10] overflow-hidden", t.skeleton)}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- merchant and admin uploads come from an external image host
          <img src={image} alt={imageAlt} className="h-full w-full object-cover" />
        ) : (
          cover && <div className="h-full w-full [&>*]:h-full [&>*]:w-full">{cover}</div>
        )}
      </div>
      <div className="space-y-1.5">
        {pill && <div>{pill}</div>}
        <h1 className={cn("text-ui-display [text-wrap:balance]", t.ink, t.heading, tone === "kids" && "font-semibold")}>{title}</h1>
        {meta && <div className={cn("text-ui-body", t.muted)}>{meta}</div>}
        {price && <div className="pt-1">{price}</div>}
      </div>
    </div>
  );
}
