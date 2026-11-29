/**
 * The household app's colour roles, resolved per tone. Two tones only:
 * - "daily": Explore, daily essentials, Bag, Account (paper, ink, terracotta).
 * - "kids": Kids Zone and the RUXs Store (cream, kids ink, Fredoka headings).
 *
 * Every component in this kit takes `tone` and reads its classes from here, so a
 * kids rail can sit on the daily Explore screen without leaking either way.
 * Values are full Tailwind class strings so the compiler can see them.
 * See docs/APP_DESIGN_SYSTEM.md §2 for the role table.
 */
export type AppTone = "daily" | "kids";

export const TONE = {
  daily: {
    page: "bg-app-surface",
    ink: "text-ink",
    muted: "text-muted",
    /** Heading font. Daily headings use the UI face. */
    heading: "",
    surface: "bg-surface",
    sunken: "bg-sunken",
    border: "border-line",
    divide: "divide-line",
    radius: "rounded-ui-card",
    iconWell: "bg-sunken text-brand-deep",
    hover: "hover:bg-sunken",
    hoverBorder: "hover:border-ink/25",
    hoverInk: "hover:text-ink",
    chevron: "text-muted",
    skeleton: "bg-sunken",
    highlight: "bg-brand-peach",
    selected: "border-ink bg-ink text-white",
    link: "text-accent",
    focus: "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    focusInset: "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
    focusWithin: "has-[a:focus-visible]:outline-accent",
    bar: "border-line bg-app-surface",
  },
  kids: {
    page: "bg-kids-cream",
    ink: "text-kids-ink",
    muted: "text-kids-muted",
    heading: "font-kids",
    surface: "bg-white",
    sunken: "bg-kids-sunken",
    border: "border-kids-line",
    divide: "divide-kids-line",
    radius: "rounded-ui-kids",
    iconWell: "bg-kids-sunken text-kids-ink",
    hover: "hover:bg-kids-cream",
    hoverBorder: "hover:border-kids-ink/30",
    hoverInk: "hover:text-kids-ink",
    chevron: "text-kids-ink/45",
    skeleton: "bg-kids-sunken",
    highlight: "bg-kids-highlight",
    selected: "border-kids-ink bg-kids-ink text-white",
    link: "text-accent",
    focus: "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink",
    focusInset: "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink",
    focusWithin: "has-[a:focus-visible]:outline-kids-ink",
    bar: "border-kids-line bg-kids-cream",
  },
} as const satisfies Record<AppTone, Record<string, string>>;

const ACTION_BASE =
  "inline-flex select-none items-center justify-center gap-2 font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-ui active:scale-[0.98] motion-reduce:transform-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const ACTION_SIZE = {
  /** The screen's one primary action and full-width buttons: 48px. */
  md: "min-h-12 px-5 text-ui-body",
  /** Inline actions inside rows and cards (Add, Skip): 44px. */
  sm: "min-h-11 px-4 text-ui-body",
} as const;

const ACTION = {
  daily: {
    primary: "rounded-ui-control bg-accent text-white hover:bg-[#A8411F]",
    secondary: "rounded-ui-control border border-line bg-surface text-ink hover:border-ink/30",
    quiet: "rounded-ui-control text-accent hover:bg-brand-peach",
    danger: "rounded-ui-control border border-bad/25 bg-surface text-bad hover:border-bad/60",
  },
  kids: {
    primary: "rounded-full bg-kids-ink text-white hover:bg-[#0F3A2C]",
    secondary: "rounded-full border border-kids-ink/20 bg-white text-kids-ink hover:border-kids-ink/45",
    quiet: "rounded-full text-kids-ink hover:bg-kids-sunken",
    danger: "rounded-full border border-bad/25 bg-white text-bad hover:border-bad/60",
  },
} as const;

export type ActionVariant = keyof (typeof ACTION)["daily"];
export type ActionSize = keyof typeof ACTION_SIZE;

/**
 * Class string for a button-styled control. Use on <button>, <Link> or <a>.
 * One "primary" per screen; everything else is secondary or quiet.
 */
export function actionClass(tone: AppTone = "daily", variant: ActionVariant = "primary", extra?: string, size: ActionSize = "md"): string {
  return [ACTION_BASE, ACTION_SIZE[size], ACTION[tone][variant], TONE[tone].focus, extra].filter(Boolean).join(" ");
}
