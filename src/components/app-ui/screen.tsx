import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TONE, type AppTone } from "./tone";

/**
 * The six household screen templates (docs/APP_DESIGN_SYSTEM.md §5).
 *
 * Every household page renders exactly one of them as its root. They own the
 * page background, the 16px gutter, the 32px section rhythm, and the bottom
 * clearance for the tab bar and a sticky action. Pages fill the slots and never
 * add their own outer padding.
 *
 * All templates are Server Components with no state; slots take any node.
 */

type Base = {
  tone?: AppTone;
  /** A ScreenHeader (or BrandHeader on Explore). Rendered outside the gutter. */
  header: ReactNode;
  className?: string;
};

/** Bottom space: tab bar only (pb-8 over the layout's tab clearance) or tab bar + a sticky action bar. */
function bottom(hasAction: boolean) {
  return hasAction ? "pb-32" : "pb-10";
}

function Shell({ tone = "daily", className, children }: { tone?: AppTone; className?: string; children: ReactNode }) {
  return <div className={cn("min-h-dvh", TONE[tone].page, className)}>{children}</div>;
}

/** The gutter and section rhythm every template uses. Exported for one-off layouts. */
export function ScreenBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("space-y-8 px-4 pt-4", className)}>{children}</div>;
}

/* ── 1. Hub ───────────────────────────────────────────────────────────────── */

/**
 * Hub: a tab root or zone home (Explore, Kids, Store). Header, then a stack of
 * Sections, in the order the route map gives. At most one highlight surface.
 * `lead` is the one thing above the fold that is about the household right now
 * (today's deliveries, an upcoming class); leave it out when there is none.
 */
export function HubScreen({ tone, header, lead, children, footer, className }: Base & { lead?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <Shell tone={tone} className={className}>
      {header}
      <ScreenBody className={bottom(Boolean(footer))}>
        {lead}
        {children}
      </ScreenBody>
      {footer}
    </Shell>
  );
}

/* ── 2. Catalog ───────────────────────────────────────────────────────────── */

/**
 * Catalog: one filtered list (a category, search, all classes, a Store shelf).
 * Header, then search and filters (ChipLinks / AgeLinks), then a result count
 * line, then the results (CardGrid of tiles or CardList of rows) or `empty`.
 * The filter block is not sticky: the header is.
 */
export function CatalogScreen({
  tone,
  header,
  search,
  filters,
  count,
  countAside,
  empty,
  children,
  footer,
  className,
}: Base & {
  search?: ReactNode;
  filters?: ReactNode;
  /** "12 classes" — plain words, polite live region so filter changes are announced. */
  count?: string;
  /** One quiet control on the count line's right, e.g. the search radius chip. */
  countAside?: ReactNode;
  /** Rendered instead of children when set. */
  empty?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const t = TONE[tone ?? "daily"];
  return (
    <Shell tone={tone} className={className}>
      {header}
      <div className={cn("px-4 pt-4", bottom(Boolean(footer)))}>
        {(search || filters) && (
          <div className="space-y-3 pb-4">
            {search}
            {filters}
          </div>
        )}
        {countAside ? (
          <div className="flex items-center justify-between gap-3 pb-3">
            <p aria-live="polite" className={cn("min-w-0 text-ui-caption", t.muted)}>
              {count && !empty ? count : null}
            </p>
            {countAside}
          </div>
        ) : (
          count &&
          !empty && (
            <p aria-live="polite" className={cn("pb-3 text-ui-caption", t.muted)}>
              {count}
            </p>
          )
        )}
        {empty ?? children}
      </div>
      {footer}
    </Shell>
  );
}

/* ── 3. Detail ────────────────────────────────────────────────────────────── */

/**
 * Detail: one thing (a class, workshop, product, store, booking type).
 * Header (bar, titleAs="span" because the hero owns the h1), MediaHero, then
 * facts and sections, then the one primary action in a StickyActionBar (`action`).
 */
export function DetailScreen({ tone, header, hero, action, children, className }: Base & { hero: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <Shell tone={tone} className={className}>
      {header}
      <ScreenBody className={cn("pt-0", bottom(Boolean(action)))}>
        {hero}
        {children}
      </ScreenBody>
      {action}
    </Shell>
  );
}

/* ── 4. Checkout ──────────────────────────────────────────────────────────── */

/**
 * Checkout: confirm and pay (Bag, subscribe, book, enrol). Header, an optional
 * Notice, then numbered-by-order sections (what, where, when, how to pay), then
 * the SummaryList, then the pay button in a StickyActionBar (`action`).
 * Each step is a Section; never a card inside a card.
 */
export function CheckoutScreen({ tone, header, notice, children, summary, action, className }: Base & { notice?: ReactNode; children: ReactNode; summary?: ReactNode; action?: ReactNode }) {
  return (
    <Shell tone={tone} className={className}>
      {header}
      <ScreenBody className={bottom(Boolean(action))}>
        {notice}
        {children}
        {summary}
      </ScreenBody>
      {action}
    </Shell>
  );
}

/* ── 5. Activity / Status ─────────────────────────────────────────────────── */

/**
 * Activity: the household's own records (orders, plans, bookings, tickets) and
 * a single record's status. Header, LinkTabs (Upcoming | Past) when there are
 * two views, then groups of rows (Section + ListGroup or CardList), newest first.
 * A single record puts StatusSteps first, then the receipt (SummaryList), then help.
 */
export function ActivityScreen({ tone, header, tabs, children, footer, className }: Base & { tabs?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <Shell tone={tone} className={className}>
      {header}
      <ScreenBody className={bottom(Boolean(footer))}>
        {tabs}
        {children}
      </ScreenBody>
      {footer}
    </Shell>
  );
}

/* ── 6. Settings ──────────────────────────────────────────────────────────── */

/**
 * Settings: Account and the pages under it (children, address, notifications).
 * Large header, an identity row (Avatar, name, one line), then ListGroups under
 * Section titles, the destructive action last and alone.
 */
export function SettingsScreen({ tone, header, identity, children, className }: Base & { identity?: ReactNode; children: ReactNode }) {
  return (
    <Shell tone={tone} className={className}>
      {header}
      <ScreenBody className={bottom(false)}>
        {identity}
        {children}
      </ScreenBody>
    </Shell>
  );
}

/** The identity row at the top of Settings: avatar, name, one line, optional action. */
export function IdentityRow({ avatar, name, sub, action, tone = "daily" }: { avatar: ReactNode; name: string; sub?: string; action?: ReactNode; tone?: AppTone }) {
  const t = TONE[tone];
  return (
    <div className="flex items-center gap-3">
      {avatar}
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-ui-title", t.ink)}>{name}</p>
        {sub && <p className={cn("truncate text-ui-caption", t.muted)}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
