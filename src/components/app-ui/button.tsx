import Link from "next/link";
import { Loader2, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { actionClass, TONE, type ActionSize, type ActionVariant, type AppTone } from "./tone";

type Common = {
  tone?: AppTone;
  variant?: ActionVariant;
  size?: ActionSize;
  /** Leading Lucide icon (20px, decorative). */
  icon?: LucideIcon;
  /** Stretch to the container width (sticky bars, sheets, forms). */
  block?: boolean;
  className?: string;
  children: ReactNode;
};

/**
 * A button. `pending` swaps the icon for a spinner, keeps the label (so the width
 * holds), blocks taps and sets aria-busy, at full opacity so it reads as working, not disabled; pair it with useFormStatus/useTransition in the caller.
 */
export function AppButton({
  tone = "daily",
  variant = "primary",
  size = "md",
  icon: Icon,
  block,
  pending = false,
  className,
  children,
  type = "button",
  disabled,
  ...rest
}: Common & { pending?: boolean } & Omit<ComponentProps<"button">, "className" | "children">) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={pending || undefined}
      className={actionClass(tone, variant, cn(block && "w-full", pending && "pointer-events-none", className), size)}
      {...rest}
    >
      {pending ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : Icon && <Icon className="h-5 w-5" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A link that looks like a button. Use it when the action navigates. */
export function AppButtonLink({
  tone = "daily",
  variant = "primary",
  size = "md",
  icon: Icon,
  block,
  className,
  children,
  ...rest
}: Common & Omit<ComponentProps<typeof Link>, "className" | "children">) {
  return (
    <Link className={actionClass(tone, variant, cn(block && "w-full", className), size)} {...rest}>
      {Icon && <Icon className="h-5 w-5" aria-hidden="true" />}
      {children}
    </Link>
  );
}

type IconButtonProps = {
  /** Required: an icon-only control has no other name. */
  label: string;
  icon: LucideIcon;
  tone?: AppTone;
  /** A small count badge (bag, notifications). Hidden at 0. */
  badge?: number;
  /** Marks the current page when the icon is a destination (wishlist, bag). */
  current?: boolean;
  className?: string;
};

function iconButtonClass(tone: AppTone, className?: string) {
  const t = TONE[tone];
  return cn("relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-150", t.ink, t.hover, t.focus, className);
}

function Badge({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-ui-micro font-bold tabular-nums text-white ring-2 ring-white"
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

function accessibleName(label: string, badge?: number) {
  return badge ? `${label}, ${badge} ${badge === 1 ? "item" : "items"}` : label;
}

/** A 44px round icon control: header actions, wishlist, close. */
export function IconButton({ label, icon: Icon, tone = "daily", badge, className, type = "button", ...rest }: IconButtonProps & Omit<ComponentProps<"button">, "className" | "children">) {
  return (
    <button type={type} aria-label={accessibleName(label, badge)} className={iconButtonClass(tone, className)} {...rest}>
      <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
      {badge ? <Badge n={badge} /> : null}
    </button>
  );
}

/** IconButton that navigates. */
export function IconLink({ label, icon: Icon, tone = "daily", badge, current, className, ...rest }: IconButtonProps & Omit<ComponentProps<typeof Link>, "className" | "children">) {
  return (
    <Link aria-label={accessibleName(label, badge)} aria-current={current ? "page" : undefined} className={iconButtonClass(tone, className)} {...rest}>
      <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
      {badge ? <Badge n={badge} /> : null}
    </Link>
  );
}
