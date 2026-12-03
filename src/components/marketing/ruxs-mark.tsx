/* eslint-disable @next/next/no-img-element */
import type { ImgHTMLAttributes } from "react";

/**
 * Official RUXs brand icon. A 128px WebP of the app icon (about 5 KB): the
 * full /brand/ruxs-app-icon.svg wraps a 350 KB embedded PNG, too heavy for a
 * mark shown on every page at 24 to 56px.
 */
export function RuxsMark({ className, alt = "RUXs", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      src="/brand/ruxs-mark-128.webp"
      alt={alt}
      width={40}
      height={40}
      className={className}
      {...props}
    />
  );
}
