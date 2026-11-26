/**
 * Shared tone tokens for the household app kit. Two tones only:
 * - "daily": the RUXs app surface (paper, ink, terracotta accent).
 * - "kids": Kids Zone and the RUXs Store (cream, kids ink, Fredoka headings).
 * Every value is a full Tailwind class string so the compiler can see it.
 */
export type AppTone = "daily" | "kids";

export const TONE = {
  daily: {
    page: "bg-app-surface",
    ink: "text-ink",
    muted: "text-muted",
    heading: "",
    surface: "bg-surface",
    border: "border-line",
    divide: "divide-line",
    radius: "rounded-card",
    iconWell: "bg-app-canvas text-ink",
    hover: "hover:bg-app-canvas",
    hoverBorder: "hover:border-ink/25",
    hoverInk: "hover:text-ink",
    chevron: "text-muted",
    skeleton: "bg-app-canvas",
    focus: "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    focusInset: "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
    bar: "border-line bg-app-surface",
  },
  kids: {
    page: "bg-kids-cream",
    ink: "text-kids-ink",
    muted: "text-kids-ink/75",
    heading: "font-kids",
    surface: "bg-white",
    border: "border-kids-ink/10",
    divide: "divide-kids-ink/10",
    radius: "rounded-[20px]",
    iconWell: "bg-kids-cream text-kids-ink",
    hover: "hover:bg-kids-cream",
    hoverBorder: "hover:border-kids-ink/25",
    hoverInk: "hover:text-kids-ink",
    chevron: "text-kids-ink/40",
    skeleton: "bg-kids-ink/[0.06]",
    focus: "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
    focusInset: "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink",
    bar: "border-kids-ink/10 bg-kids-cream",
  },
} as const satisfies Record<AppTone, Record<string, string>>;

const ACTION_BASE =
  "inline-flex min-h-12 select-none items-center justify-center gap-2 px-5 text-[15px] font-semibold transition-colors active:scale-[0.98] motion-reduce:transform-none disabled:pointer-events-none disabled:opacity-50";

const ACTION = {
  daily: {
    primary: "rounded-control bg-accent text-white hover:bg-accent/90",
    secondary: "rounded-control border border-line bg-surface text-ink hover:border-ink/30",
  },
  kids: {
    primary: "rounded-full bg-kids-ink text-white hover:bg-kids-ink/90",
    secondary: "rounded-full border border-kids-ink/15 bg-white text-kids-ink hover:border-kids-ink/40",
  },
} as const;

/**
 * Class string for the screen's one primary action (48px tall) or a quiet
 * secondary one. Use on <button>, <Link> or <a>.
 */
export function actionClass(tone: AppTone = "daily", variant: "primary" | "secondary" = "primary", extra?: string): string {
  return [ACTION_BASE, ACTION[tone][variant], TONE[tone].focus, extra].filter(Boolean).join(" ");
}
