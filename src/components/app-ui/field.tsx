import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * Class for a text input, select or textarea: 48px, 16px text (no iOS zoom),
 * hairline border that darkens on focus, red when invalid (aria-invalid).
 */
export function inputClass(tone: AppTone = "daily", extra?: string): string {
  const t = TONE[tone];
  return cn(
    "block min-h-12 w-full min-w-0 rounded-ui-control border px-4 py-3 text-ui-input transition-colors duration-150",
    t.surface,
    t.border,
    t.ink,
    tone === "kids" ? "placeholder:text-kids-muted focus:border-kids-ink" : "placeholder:text-muted focus:border-ink",
    "aria-[invalid=true]:border-bad disabled:opacity-60",
    t.focus,
    extra
  );
}

type FieldProps = {
  label: string;
  /** The control's id; the label, hint and error are wired to it. */
  htmlFor: string;
  hint?: string;
  /** Shown in red under the control. Also set aria-invalid on the control. */
  error?: string;
  optional?: boolean;
  tone?: AppTone;
  className?: string;
  children: ReactNode;
};

/**
 * Label above, control, then hint or error. Give the control
 * `aria-describedby={fieldDescribedBy(id, { hint, error })}`.
 */
export function AppField({ label, htmlFor, hint, error, optional, tone = "daily", className, children }: FieldProps) {
  const t = TONE[tone];
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className={cn("block text-ui-body font-semibold", t.ink)}>
        {label}
        {optional && <span className={cn("font-normal", t.muted)}> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-ui-caption font-medium text-bad">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${htmlFor}-hint`} className={cn("text-ui-caption", t.muted)}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function fieldDescribedBy(id: string, { hint, error }: { hint?: string; error?: string }): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

/** A plain input already styled. */
export function AppInput({ tone = "daily", className, ...props }: { tone?: AppTone } & ComponentProps<"input">) {
  return <input className={inputClass(tone, className)} {...props} />;
}

/**
 * One choice from a short list, as a radio card (payment method, delivery slot,
 * child). Put several in a <fieldset> with a <legend>.
 */
export function ChoiceCard({
  name,
  value,
  title,
  sub,
  trailing,
  tone = "daily",
  ...rest
}: { name: string; value: string; title: string; sub?: string; trailing?: ReactNode; tone?: AppTone } & Omit<ComponentProps<"input">, "type" | "name" | "value">) {
  const t = TONE[tone];
  return (
    <label
      className={cn(
        "flex min-h-14 cursor-pointer items-center gap-3 border px-4 py-3 transition-colors duration-150",
        t.radius,
        t.surface,
        t.border,
        t.hoverBorder,
        tone === "kids" ? "has-[:checked]:border-kids-ink has-[:checked]:bg-kids-cream" : "has-[:checked]:border-ink has-[:checked]:bg-app-surface",
        tone === "kids" ? "has-[:focus-visible]:outline-kids-ink" : "has-[:focus-visible]:outline-accent",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
      )}
    >
      <input type="radio" name={name} value={value} className={cn("h-5 w-5 shrink-0 focus-visible:outline-none", tone === "kids" ? "accent-kids-ink" : "accent-accent")} {...rest} />
      <span className="min-w-0 flex-1">
        <span className={cn("block text-ui-body font-semibold", t.ink)}>{title}</span>
        {sub && <span className={cn("block text-ui-caption", t.muted)}>{sub}</span>}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
    </label>
  );
}
