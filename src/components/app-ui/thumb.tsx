import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

const SIZE = { sm: "h-10 w-10", md: "h-14 w-14", lg: "h-20 w-20" } as const;

/** A square image for rows (bag lines, orders). Falls back to `cover` (CoverArt). */
export function Thumb({ image, cover, size = "md", tone = "daily", className }: { image?: string | null; cover?: ReactNode; size?: keyof typeof SIZE; tone?: AppTone; className?: string }) {
  const t = TONE[tone];
  return (
    <span className={cn("block shrink-0 overflow-hidden rounded-ui-control", SIZE[size], t.skeleton, className)}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- merchant and admin uploads come from an external image host
        <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        cover && <span className="block h-full w-full [&>*]:h-full [&>*]:w-full">{cover}</span>
      )}
    </span>
  );
}

/** Initials in a circle: the account, a child, a provider without a logo. */
export function Avatar({ name, size = "md", tone = "daily", className }: { name: string; size?: "sm" | "md" | "lg"; tone?: AppTone; className?: string }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-bold",
        size === "sm" ? "h-10 w-10 text-ui-body" : size === "md" ? "h-12 w-12 text-ui-title" : "h-16 w-16 text-ui-heading",
        tone === "kids" ? "bg-kids-highlight text-kids-ink" : "bg-brand-leaf text-brand-deep",
        className
      )}
    >
      {initials}
    </span>
  );
}
