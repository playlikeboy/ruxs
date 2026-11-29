# RUXs household app — design system

Scope: the household app at `/app/**` (`src/app/(shop)/app`). Merchant, admin and marketing keep `DESIGN.md` as they are; nothing here changes them. Where this file and `DESIGN.md` disagree about the household app, this file wins.

- Kit: `src/components/app-ui/*`
- Tokens: `src/app/globals.css` (the `ui-*`, `sunken`, `kids-line`, `kids-muted`, `kids-sunken` and `kids-highlight` names)
- Live showcase (dev only): `/design-kit`, from `src/app/(shop)/design-kit/page.tsx`. It returns 404 in production.

---

## 0. Audit: why the app feels random

**How this was done.** The signed-in baseline (`.qa/screens/before/`) does not exist. Creating the QA Hexclave user was blocked, so no signed-in screenshot could be taken. This audit comes from reading the source of every household route and its feature components. It also uses measurements across the 46 route files and the ~9,300 lines of household feature components. One finding (F1) was checked in a real browser on the local dev server. No other screen in this section was looked at rendered.

| # | Finding | Evidence |
|---|---|---|
| F1 | **The app never rendered its typeface.** `--font-sans: var(--font-geist-sans)` and `--font-kids: var(--font-fredoka)` were plain `@theme` variables. Tailwind emits those at `:root`, but next/font sets `--font-geist-sans` on `<body>` and `--font-fredoka` on the Kids layout `<div>`. So at `:root` they resolved to invalid, and every surface fell back to the system stack: no Geist anywhere, and no Fredoka in Kids. **Fixed** (see §2.3). | Computed `font-family` on the dev server before the fix: `-apple-system, … Noto Sans, Arial`, with every `FontFace` "unloaded". After the fix: `Geist…` and `Fredoka…`, all loaded. |
| F2 | **Three type systems in use at once.** Pages use px sizes (`text-[15px]` ×80, `[13px]` ×43). Feature components mix those with Tailwind's scale (`text-sm` ×115, `text-xs` ×84, `text-base`, `text-lg`, `text-xl`, `text-2xl`, `text-3xl`) and with odd sizes (`[10px]`, `[11px]` ×14, `[12px]`, `[28px]`). | grep over `features/{consumer,kids,store,…}/components` |
| F3 | **16 different corner radii.** In use: `rounded-full`, `-control`, `-card`, `-[20px]`, `-[16px]`, `-[14px]`, `-[12px]`, `-[10px]`, `-[8px]`, `-[3px]`, `-xl`, `-2xl`, `-lg`, `-md`, `-sm` and plain `rounded`. A 12px control radius exists as both `rounded-control` and `rounded-[12px]`. | same |
| F4 | **Four header systems.** `ScreenHeader` (app-ui), `PageHeader` (consumer), `StoreBar` (store), and `KidsPageHeader` (a 28px Fredoka h1). There are also two dead ones: `KidsHeader` and `KidsSubNav`, which nothing imports. Tab roots use a 22px header, the Store home its own large title, and Explore a logo row. | `features/*/components/*header*`, `store-bag-link.tsx`, `kids-ui.tsx` |
| F5 | **Two button systems.** `actionClass()` gives 48px buttons with 15px text. `kidsPrimaryButton` gives 44px buttons with 14px bold text and a shadow, and 5 files still use it. Kids secondaries also differ in border alpha. | `kids-ui.tsx`, `tone.ts` |
| F6 | **Four status-chip implementations.** `Pill`, `consumer/status-pill` (12px, `py-1`), `store/store-status`, `support/ticket-status-badge` (ring + dot) and `KidsTag`. The same status looks different on Orders and on Store orders. | grep `TONE` maps |
| F7 | **Elevation is ad hoc.** `shadow`, `shadow-xs`, `shadow-sm`, `shadow-md` and three bespoke shadows appear. Kids cards add a shadow on top of a border, which DESIGN.md calls double elevation. | grep `shadow` |
| F8 | **The Bag is split in two.** `/app/cart` holds the local-store cart plus a row that links to a second page, `/app/kids/shop/bag`. That second page has its own header, its own badge and its own checkout. The tab says "Cart" but its badge counts only the local cart, so a Store bag with 3 items shows no badge. | `cart/page.tsx`, `tab-bar.tsx`, `store-bag-link.tsx` |
| F9 | **Kids pages have a different frame.** The Kids layout wraps pages in `max-w-3xl px-4`, while daily pages add `px-4` themselves. Every kids header therefore needs `bleed`, and anything forgotten ends up with doubled or missing gutters. | `(kids)/kids/layout.tsx` |
| F10 | **Explore has no hierarchy.** The order is: Today row, a big kids feature card, Child's age, Classes rail, Store rail, Daily essentials grid, a sub-heading "Stores near you" (an h3 under an h2, styled differently), store cards, a "See all stores" link, and finally a banner carousel at the very bottom. That is three tones (daily, kids Fredoka, banner pastels) and two promotional surfaces on one screen. | `app/page.tsx` |
| F11 | **Feature components bypass the kit.** Measured 89 `rounded-full`, 23 `rounded-xl` and hand-rolled cards and rows in `features/kids` and `features/store`. Pages built on the kit look calm; the components inside them do not. | grep |
| F12 | **Pastels are used as decoration.** `kids-mint/-sunny/-sky/-peach` sit behind tags and chips across one screen. DESIGN.md asks for one highlight surface per view. | grep `bg-kids-*` |
| F13 | **The nav icon is ambiguous.** Explore uses a `House` icon while the brand mark is also a house. Store uses `Store`, which is also the "More" category icon. | `tab-bar.tsx` |

What already works and is kept: the `tone` prop model (daily/kids), `ListGroup`/`ListRow`, `MediaCard` with a stretched link, real-link filters, `CoverArt` instead of emoji, `aria-current` everywhere, and server-first pages.

---

## 1. Principles

1. **One template per screen.** Every route renders one of six templates (§5). The template owns the background, the gutter, the section rhythm and the bottom clearance. A page fills slots and adds no outer padding.
2. **One of each.** One header per screen, one primary action per screen, one card style, one highlight surface at most, and one icon set (Lucide, 1.9–2.2 stroke).
3. **Kids first, calm always.** Kids gets warmth from cream, forest ink, Fredoka headings, pill buttons, 20px corners and drawn cover art. It does not get it from more colours, more motion or more boxes.
4. **Content leads.** Real photos when a merchant uploaded one, otherwise `CoverArt`. There are no emoji in UI chrome, and text never sits on an image.
5. **Status = word + colour.** A `Pill` always says the state in words. Colour is the second signal. Steps say "(current step)" to screen readers.
6. **Phone first at 390px.** No horizontal page scroll. Rails and chip rows scroll inside themselves. Touch targets are at least 44px, primary actions 48px, inputs 16px, and focus is always visible.
7. **Honest.** Prices come from integer paise via `formatINR`. Nothing implies coverage, ratings or stock that the data does not say ("New" rather than an invented score).

---

## 2. Tokens

All tokens are new names. Merchant, admin and marketing never reference them, so adding them changes nothing there.

### 2.1 Colour roles

Components never pick colours; they read roles from `TONE[tone]` in `tone.ts`.

| Role | Daily | Kids | Used for |
|---|---|---|---|
| page | `app-surface` #FFFDF8 | `kids-cream` #FFF7EA | Screen background (the template sets it) |
| surface | `surface` #FFF | white | Cards, list groups, inputs, sticky bars' content |
| sunken | `sunken` #F4F0E8 | `kids-sunken` #F4EEE1 | Icon wells, segmented track, skeletons |
| ink | `ink` #20241F | `kids-ink` #174737 | Titles, body |
| muted | `muted` #716C62 (≥4.6:1 on page) | `kids-muted` #4F6F63 (≥5.2:1) | Meta lines, captions, placeholders |
| line | `line` #E9E3D8 | `kids-line` #E2E6DE | Hairlines, card borders |
| primary | `accent` #BD4B2A, white text 5:1 | `kids-ink`, white text 10:1 | The one primary button |
| link | `accent` | `accent` | "See all", inline links |
| selected | ink fill, white text | kids-ink fill, white text | Active chip, active age |
| highlight | `brand-peach` #FFF0E8 | `kids-highlight` #FFE9D6 | The one FeatureCard per hub; empty-state icon disc |
| brand | `brand-deep` #07583F | — | Wordmark, active tab |

Status (shared by both tones, always with a word):

| Status | Fill | Ink | Words |
|---|---|---|---|
| good | `brand-leaf` | `good` | Delivered, Paid, Confirmed, Open |
| warn | `brand-butter` | `warn` | Due, 2 left, Awaiting payment |
| bad | `bad/10` | `bad` | Cancelled, Failed, Out of stock |
| info | `brand-water` | #1F5573 | On the way, Scheduled |
| accent | `brand-peach` | `accent` | New |
| neutral | `sunken` | `ink` | Skipped, Draft, Closed |

The kids pastels `kids-mint`, `kids-sunny`, `kids-sky` and `kids-peach` are for `CoverArt` only. They are not used as chip or card backgrounds.

### 2.2 Type scale (`text-ui-*`)

Size, line height, weight and tracking travel together. **Nothing else.** No `text-sm`, `text-xs`, `text-[Npx]` or `text-lg` in household code.

| Token | Size/line | Weight | Use |
|---|---|---|---|
| `text-ui-display` | 28/34, −0.02em | 700 | Detail hero title (h1) |
| `text-ui-heading` | 22/28, −0.02em | 700 (kids 600 Fredoka) | Tab-root title, FeatureCard headline |
| `text-ui-title` | 17/22, −0.01em | 600 | Bar title, Section h2 (kids: 19/24 Fredoka), totals |
| `text-ui-body` | 15/22 | 400; 600 for list titles/buttons | Everything readable |
| `text-ui-input` | 16/24 | 400 | Inputs, selects, textareas (no iOS zoom) |
| `text-ui-caption` | 13/18 | 400; 600 in pills | One meta line, hints, errors |
| `text-ui-micro` | 12/16 | 600 | Tab labels, badges only |

Fonts: Geist everywhere. Fredoka (`font-kids`) is used only on kids-tone headings: the Section h2, card titles, hero h1, the large header, and FeatureCard. Prices and counts are `tabular-nums`.

### 2.3 Font fix (applies to all surfaces)

`--font-sans`, `--font-mono` and `--font-kids` now live in `@theme inline`, and `body` names `var(--font-geist-sans)` directly. This is the fix for F1. Merchant, admin and marketing now render Geist as `DESIGN.md` always intended. Their text gets slightly narrower than the system fallback they were actually showing. Fredoka is loaded only where `--font-fredoka` is set: the Kids layout and `/design-kit`. **Group D must also load Fredoka in the app layout** so kids-tone sections on Explore get it (§7 D).

### 2.4 Spacing (4px grid)

| Name | Value | Where |
|---|---|---|
| gutter | 16 (`px-4`) | Left/right of every screen. Rails bleed with `-mx-4 px-4` |
| section gap | 32 (`space-y-8`) | Between Sections (ScreenBody) |
| heading → content | 12 (`space-y-3`) | Inside a Section |
| item gap | 12 (`gap-3`) | Cards in grids, rails and lists |
| card padding | 16 (`p-4`); 12 (`p-3`) in tiles and row cards | |
| row | min 56, `px-4 py-3`, 12 gap | ListRow |
| header → body | 16 (`pt-4`) | ScreenBody |
| bottom clearance | 40 (`pb-10`); 128 (`pb-32`) with a sticky action | Template does it; layout adds the 64px tab bar |

### 2.5 Radii

| Token | Value | Use |
|---|---|---|
| `rounded-ui-control` | 12 | Inputs, daily buttons, icon wells, thumbs |
| `rounded-ui-card` | 16 | Daily cards, list groups, notices |
| `rounded-ui-kids` | 20 | Kids cards, list groups, age buttons |
| `rounded-ui-sheet` | 24 | Sheets and dialogs |
| `rounded-full` | — | Kids buttons, chips, pills, icon buttons, steppers |

### 2.6 Elevation

- **Level 0: cards.** A hairline border, no shadow. This applies to every card in both tones.
- **Level 1: bars.** The sticky header, the sticky action bar and the tab bar use a surface fill plus one hairline (`border-b`/`border-t`), no shadow.
- **Level 2: floating.** Sheets, dialogs, toasts and the selected segment use `shadow-ui-float`, or `shadow-ui-raised` for the segment. They never also get a border.

### 2.7 Motion

- One curve, `ease-ui` (`cubic-bezier(.16,1,.3,1)`), with `duration-150` for colour and press and `200` for sheets.
- Press feedback is `active:scale-[0.98]`, with `motion-reduce:transform-none`.
- Loading is `animate-pulse`, with `motion-reduce:animate-none`.
- The only "delight" is the existing CoverArt motif lift on hover or press. There are no entrance animations and no looping motion on working screens (`cover-art-live` only on a hub's single FeatureCard, if at all).
- The global reduced-motion rule in `globals.css` stays.

---

## 3. Layout grid

- **Frame:** the app layout keeps the `max-w-md` (448px) centred column on `app-canvas`, with the tab bar pinned inside the same width.
- **Gutter:** 16px. Content width at 390px is 358px.
- **Grid:** catalog tiles use 2 columns with a 12px gap, giving 173px tiles at 390px (3 columns from 640px). Rail widths are `sm` 152, `md` 232 and `lg` 300, so the next card always peeks.
- **Shortcuts:** a 4-column grid with 8px column gap and 16px row gap.
- **Kids frame:** the Kids layout must not add padding or a max width (§7 B). Templates own both.

---

## 4. Navigation model

**Four tabs:** Explore · Store · Bag · Account (`APP_TABS` in `tab-bar-view.tsx`).

| Tab | Root | Owns paths | Icon |
|---|---|---|---|
| Explore | `/app` | `/app`, `/app/search`, `/app/category/*`, `/app/store/*`, `/app/kids` and its browse pages (`activities`, `workshops`, `kits`, `services/*`, `workshops/*`, `providers/*`) | `Compass` |
| Store | `/app/kids/shop` | `/app/kids/shop/**` except `orders` | `Store` |
| Bag | `/app/cart` | `/app/cart` | `ShoppingBag` |
| Account | `/app/account` | `/app/account`, `orders`, `plans`, `bookings`, `tickets`, `/app/kids/{bookings,children,passes}`, `/app/kids/shop/orders/**` | `UserRound` |

**Bag (owner decision).** One tab replaces Cart.
- `/app/cart` is the Bag, built on the Checkout template. It has two sections, each with its own checkout:
  1. **The local store**: items from one neighbourhood store (`cart-store`). It pays on delivery or adds to the monthly bill. Its "Place order" button sits in the StickyActionBar.
  2. **RUXs Store**: items from `bag-store`. Its own address, delivery and payment step runs inline, ending in a block "Check out RUXs Store · ₹N" secondary button, or its own sub-flow on the same page.
- When both sections have items, show the info Notice "Two checkouts: local stores and the RUXs Store deliver separately". When one is empty, hide it entirely; when both are empty, show the empty state.
- **One badge** on the tab shows `cartCount(useCart()) + bagCount(useStoreBag())`. The screen-reader text is ", N items".
- `/app/kids/shop/bag` redirects (`redirect("/app/cart")`) to the Bag. Every bag or cart icon and "View cart" bar points to `/app/cart`, and the label reads "Bag".

**Inside a tab:**
- A tab root uses the large header (Explore uses `BrandHeader`).
- Every other screen uses the sticky bar header with a back link to its parent in this table, never `history.back()`.
- Kids family shortcuts (Bookings, Children, Passes) live in Account, not in kids headers. A kids hub header may carry one IconLink (Bookings).
- The Store bar carries at most Wishlist plus Bag (Bag goes to `/app/cart`).

**Active tab:** forest-green icon and label, and a `brand-leaf` pill behind the icon so the state has a shape as well as colour. `aria-current="page"` is set.

---

## 5. Screen templates (`screen.tsx`)

All are Server Components. `tone` sets the page background, and every slot takes any node. The `header` slot always sits outside the gutter.

### 5.1 Hub (`HubScreen`)
For tab roots and zone homes.
```
header      BrandHeader (Explore) | ScreenHeader size="large" | bar for Kids
ScreenBody  px-4 pt-4 space-y-8
  lead?     the ONE "about you right now" row (ListGroup with one ListRow) — today's deliveries, next class
  children  Sections in route-map order; at most one FeatureCard
footer?     StickyActionBar / ViewCartBar (adds pb-32)
```

### 5.2 Catalog (`CatalogScreen`)
For one filtered set.
```
header   ScreenHeader (bar)
search?  SearchField
filters? ChipLinks (topics/categories) and/or AgeLinks; not sticky
count?   "12 classes" caption, aria-live=polite
results  CardGrid (tiles: products) | CardList (row cards: classes, stores)
empty    AppEmptyState with one secondary action ("Show all ages")
footer?  ViewCartBar
```
Pagination is "Load more" at the end, never infinite scroll.

### 5.3 Detail (`DetailScreen`)
For one thing.
```
header  ScreenHeader bar, titleAs="span" (the hero owns h1); ≤2 IconButtons (Save, Share)
hero    MediaHero: 16:10 bleed media → Pill? → h1 (display) → meta line → PriceTag lg
body    FactList (2-col) → Sections: About, Schedule/Options, Provider (ListRow), Reviews → policy text last
action  StickyActionBar: ActionSummary (caption + amount) + ONE primary button
```

### 5.4 Checkout (`CheckoutScreen`)
For confirm and pay.
```
header   ScreenHeader (bar; Bag is large)
notice?  Notice (cutoff passed, store closed, payment failed)
steps    Sections in this order: What (items/stepper) → Who (child) → Where (address ListRow, "Change") → When (ChoiceCards / date) → How to pay (ChoiceCards)
summary  SummaryList (lines, total; integer paise)
action   StickyActionBar: ActionSummary + primary ("Place order" | "Pay ₹N" | "Book" | "Enrol")
```
Errors go inline under the field (AppField `error`) and in a `bad` Notice at the top on submit failure.

### 5.5 Activity / Status (`ActivityScreen`)
For your records and one record.
```
List:   header(bar) → tabs? LinkTabs (Active|Past or Upcoming|Past, with counts) → Sections by time ("Today", "This week", "Earlier") of ListGroup rows: Thumb + title + status Pill on the sub line → empty state per tab
Record: header(bar) → StatusSteps (or Notice for one-off states) → items ListGroup → SummaryList → actions (secondary: Cancel, Report) → Help ListRow
```

### 5.6 Settings (`SettingsScreen`)
For Account and its sub-pages.
```
header    ScreenHeader size="large"
identity  IdentityRow (Avatar, name, address line)
groups    Section "Your activity" → ListGroup of ListRows (icon wells)
          Section "Settings" → disclosure rows (address, notifications, tap feedback)
          Section "Help" → Help and support, Privacy, For businesses
          Sign out last: ListRow intent="danger" (or danger button)
```

---

## 6. Component library (`src/components/app-ui`)

Every component takes `tone?: "daily" | "kids"` (default daily) unless noted. **Daily vs kids** differences come only from `TONE`: page colour, ink, muted, line, the 16 vs 20 radius, Fredoka on headings, and rectangular vs pill buttons and segments.

| Component | File | Anatomy | States / variants |
|---|---|---|---|
| `actionClass(tone, variant, extra, size)` | tone.ts | Class string for buttons and links | variant `primary`, `secondary`, `quiet`, `danger`; size `md` 48, `sm` 44; hover, active scale, focus ring, disabled 50% |
| `AppButton` / `AppButtonLink` | button.tsx | Optional icon (20) + label | `pending` (spinner, aria-busy, full opacity, taps blocked), `block`, disabled |
| `IconButton` / `IconLink` | button.tsx | 44px round, 22px icon, required `label` | `badge` count (99+), `current` |
| `ScreenHeader` | screen-header.tsx | bar: back 44 · title 17 (+caption subtitle) · ≤2 actions; large: 22 title (+15 subtitle) · actions | `size` bar or large, `titleAs` h1 or span, `bleed` (legacy) |
| `BrandHeader` | screen-header.tsx | Mark + "RUXs" · trailing (location chip) · search slot | Explore only |
| `AppTabBarView` | tab-bar-view.tsx | 4 tabs, 64px + safe area, icon in pill, 12px label, Bag badge | `active`, `bagCount`; presentational, wired by the client TabBar |
| `Section` | section.tsx | h2 (17 or kids 19 Fredoka) · optional lead · "See all ›" | `level` 2 or 3, `hideTitle` |
| `ListGroup` / `ListRow` | list-row.tsx | Card of 56px rows: icon well or media · title · sub · trailing · chevron | `status` pill on the sub line, `intent="danger"`, link or static |
| `MediaCard` | media-card.tsx | Media · title (2 lines) · meta (1 line) · price · action | `layout` tile or row, `aspect` wide or square, `pill`, `action` outside the link |
| `CardGrid` / `CardList` | media-card.tsx | 2/3-col grid; 1-col stack | — |
| `Rail` / `RailItem` | rail.tsx | Bleeding snap scroller | widths sm, md, lg |
| `FeatureCard` | feature-card.tsx | Cover · heading · line · action, on the highlight fill | One per hub |
| `ShortcutGrid` | feature-card.tsx | 4-up `CategoryTile`s | — |
| `MediaHero` | media-hero.tsx | Bleed 16:10 media · pill · h1 · meta · price | photo or CoverArt |
| `FactList` | fact-list.tsx | 2-col icon · label · value | values wrap |
| `SummaryList` | fact-list.tsx | Lines · hairline · total (paise) · note | discount lines in green with "−", `freeLabel` |
| `Pill` | pill.tsx | Word ± dot ± 14px icon | neutral, good, warn, bad, info, accent |
| `Notice` | notice.tsx | Icon · title · line · action on a full tint | info, good, warn, bad (bad = role alert) |
| `StatusSteps` | status-steps.tsx | Vertical steps, ticks, current dot | `stopped` (cancelled or refunded) |
| `LinkTabs` | link-tabs.tsx | Segmented links (2–3) | `count`, kids pill shape |
| `ChipLinks` | chip-links.tsx | Scrolling filter chips (links) | active filled, optional icon |
| `AgeLinks` | age-links.tsx | 4 equal age buttons | `active` |
| `SearchField` | search-field.tsx | GET form, magnifier, 16px input | kids is a pill |
| `AppField` / `AppInput` / `inputClass` / `fieldDescribedBy` | field.tsx | Label · control · hint or error | `optional`, `aria-invalid` red |
| `ChoiceCard` | field.tsx | Radio card: radio · title · sub · trailing | checked border, focus ring |
| `QuantityStepper` (client) | quantity-stepper.tsx | − n + in 44px buttons; bin at min | `removable`, `max`, disabled |
| `Thumb` / `Avatar` | thumb.tsx | Square image or CoverArt; initials | sizes sm, md, lg |
| `StickyActionBar` / `ActionSummary` | sticky-action-bar.tsx | Pinned bar above tabs: caption + amount · one button | `overTabBar=false` |
| `AppEmptyState` | empty-state.tsx | 56px icon disc · title · line · one action | `kind="error"`, `framed`, `size` screen or compact |
| `SkeletonList` | skeleton-list.tsx | Shape-matched placeholders | list, rail, grid, rows, detail |
| Templates | screen.tsx | §5 | — |

Retired after the builders migrate. Do not use these in new code; each group deletes its own:
- `features/kids/components/kids-ui.tsx` (`kidsCard`, `kidsPrimaryButton`, `KidsPageHeader`, `KidsSection`, `KidsTag`, `KidsRating` becomes a Pill)
- `kids-header.tsx` and `kids-sub-nav.tsx` (dead)
- `consumer/components/page-header.tsx` (household use only; merchant pages import `components/ui/card` PageHeader, which is a different component)
- `consumer/status-pill.tsx`, `store/store-status.tsx` and `support/ticket-status-badge.tsx`: these become a status → `Pill` map in each feature
- `components/ui/segmented.tsx`, for household use only

Rules for builders:
- No `text-[Npx]`, `text-sm/xs/lg`, `rounded-[Npx]`, `rounded-xl/2xl/lg/md`, `shadow-*` or kids pastel backgrounds in household files. Use the tokens and kit.
- Every list has an empty state, every route has `loading.tsx` using `SkeletonList`, and every data screen handles failure with `AppEmptyState kind="error"` or a segment `error.tsx`.
- Icons are Lucide only, decorative ones carry `aria-hidden`, and icon-only controls need a `label`.

---

## 7. Route map

The primary action is the only `primary` button on the screen.

### Group A: Explore, category, search, vendor store, booking, subscribe

| Route | Template | Sections, in order | Primary action |
|---|---|---|---|
| `/app` | Hub (daily) | BrandHeader (location chip, SearchField) → lead: Today's deliveries row (if any) → FeatureCard kids "Classes, camps and kits for your child" → Section kids "Classes near you" rail (md) → Section "Daily essentials" ShortcutGrid → Section "Stores near you" CardList (row cards, 4) + "See all" → Section kids "From the RUXs Store" rail (sm) → HeroCarousel is removed, or becomes the FeatureCard source (one highlight only) | "Explore Kids" (FeatureCard) |
| `/app/search` | Catalog | SearchField → ChipLinks categories → radius as a chip that opens the picker → count → CardList of stores | — (ViewCartBar footer when the cart has items) |
| `/app/category/[kind]` | Catalog | Bar "Tiffin" → ChipLinks (veg, open now…) → count → CardList of row cards → empty "No tiffin stores within N km" + "Change radius" | — |
| `/app/store/[slug]` | Detail (daily) | MediaHero (store cover, open/closed Pill, area · distance) → FactList (Delivers, Cutoff, Min order, Pays) → Section "Menu" or "Plans" (ListGroup rows with Add stepper) → Reviews → Report | Footer bar "View bag · ₹N" when items exist |
| `/app/store/[slug]/subscribe/[productId]` | Checkout | What (product, qty) → When (days ChoiceCards, start date) → Where → SummaryList (per day, per month) | "Start plan" |
| `/app/store/[slug]/book/[serviceId]` | Checkout | What (service) → When (slot picker) → Where → SummaryList | "Book" |

Files: `src/app/(shop)/app/{page,loading,search,category,store}/**`; `features/consumer/components/{search-bar,location-chip,store-card,store-cover,store-filter-list,category-bar,search-radius-picker,add-to-cart,veg-mark,view-cart-bar,subscribe-form,hero-subscription-plans,mode-switch,today-card}.tsx`; `features/bookings/components/{booking-picker,provider-page,slot-calendar}.tsx`; `features/banners/components/hero-carousel.tsx`; `features/reviews/components/{rating-badge,review-form,review-list}.tsx`. Group B and group D also import `store-cover` and `search-radius-picker` but do not edit them. `view-cart-bar` is relabelled "View bag" and points to `/app/cart`.

### Group B: Kids

The layout `(kids)/kids/layout.tsx` keeps loading Fredoka and the metadata, but drops `<main className="max-w-3xl px-4 …">`: it renders children bare, and templates own the frame. Every kids page passes `tone="kids"` to its template and to every kit component, and pages drop `bleed`.

| Route | Template | Sections, in order | Primary action |
|---|---|---|---|
| `/app/kids` | Hub (kids), bar header "Kids" back to Explore, one IconLink Bookings | lead: next booking row (if any) → SearchField → "Child's age" AgeLinks → "Topics" rail (CoverArt tiles) → "Popular classes" CardList (3 row cards) → "Workshops and camps" rail → "More for families" ListGroup (Kits, Safety promise) | — (search) |
| `/app/kids/activities` | Catalog | SearchField → ChipLinks topics → AgeLinks → radius chip → count → CardList row cards → empty with "Show all ages" | — |
| `/app/kids/workshops` | Catalog | ChipLinks (This week, Weekend, Camps) → AgeLinks → CardList row cards with date + seats Pill | — |
| `/app/kids/kits` | Catalog | ChipLinks → CardGrid tiles | — |
| `/app/kids/services/[id]` | Detail | MediaHero (topic CoverArt, "Safety checked" Pill, provider · area, price/session) → FactList (Ages, Duration, Where, Mode) → About → Schedule → Provider row → Materials fee note | "Book a trial" |
| `/app/kids/workshops/[id]` | Detail | Hero (date Pill) → FactList (When, Ages, Seats left, Where) → What they'll make → Sessions list → Provider | "Enrol · ₹N" |
| `/app/kids/providers/[slug]` | Detail | Hero → FactList → Classes CardList → Workshops rail → Safety | — (each card links) |
| `/app/kids/bookings` | Activity | LinkTabs Upcoming/Past → by-date Sections → rows (child · class, status on sub line) | — |
| `/app/kids/children` | Settings (kids) | Children ListGroup (Avatar rows) → "Add child" form (AppField) | "Save child" |
| `/app/kids/passes` | Activity | Active passes (sessions left Pill) → Past | — |

Files: everything under `src/app/(shop)/app/(kids)/kids/**` except `shop/**`; `features/kids/components/{kids-activities-view,kids-activity-card,kids-category-strip,kids-kit-card,kids-safety-guarantee,kids-workshop-card,bookings-manager,children-manager,passes-manager,service-booking-form,workshop-enroll-form,kids-video-dialog,kids-ui,kids-header,kids-sub-nav}.tsx`. Merchant and admin kids components are not touched: `kids-workspace`, `kids-class-form`, `kids-workshop-form`, `kids-listings`, `admin-kids-console-manager`, `provider-booking-actions`. Because `kids-workspace` imports `KidsSection`, keep that export until merchant code moves off it.

### Group C: RUXs Store and the unified Bag

| Route | Template | Sections, in order | Primary action |
|---|---|---|---|
| `/app/kids/shop` | Hub (kids), large header "RUXs Store", actions Wishlist + Bag | closed Notice? → ChipLinks categories → AgeLinks (store bands) → 2 collection rails → Featured rail → "All products" CardGrid | — |
| `/app/kids/shop/[category]` | Catalog | Bar → ChipLinks (sibling categories) → age → count → CardGrid | — |
| `/app/kids/shop/c/[slug]` | Catalog | Bar (collection title) → lead line → CardGrid | — |
| `/app/kids/shop/p/[slug]` | Detail | Gallery as hero (product-gallery inside MediaHero media) → stock Pill → FactList (Ages, In the box, Ships in) → Description → Reviews → "You may also like" rail | "Add to bag · ₹N" (Notify me when out of stock) |
| `/app/kids/shop/wishlist` | Catalog | CardGrid → empty "Tap the heart on any product" | — |
| `/app/kids/shop/orders` | Activity | LinkTabs Active/Past → rows with status on the sub line | — |
| `/app/kids/shop/orders/[id]` | Activity (record) | StatusSteps → items ListGroup → SummaryList → address → actions (Return, Review) → Help | — (secondary only) |
| `/app/cart` (the Bag) | Checkout (large header "Bag") | §4 Bag: Notice (both) → Section *store name* (lines with stepper, delivery note, address, pay ChoiceCards, SummaryList) → Section "RUXs Store" (lines, address, payment, summary, its checkout button) → empty state if both empty | The local "Place order" in the StickyActionBar when the local cart has items, otherwise "Pay ₹N" for the Store |
| `/app/kids/shop/bag` | — | `redirect("/app/cart")` | — |

Files: `src/app/(shop)/app/(kids)/kids/shop/**`, `src/app/(shop)/app/cart/page.tsx` (+ a new `cart/loading.tsx`); `features/store/components/*` (store household components); `features/consumer/components/{checkout,cart-store}.ts(x)`. `cart-store` and `bag-store` are state: do not change their storage keys or shapes.

### Group D: Account, orders, plans, bookings, tickets, tab bar and app layout

| Route | Template | Sections, in order | Primary action |
|---|---|---|---|
| `/app/account` | Settings | IdentityRow → Your activity (Orders, Plans and bills, Bookings, Children, Passes, RUXs Store orders) → Settings (Address disclosure, Notifications, Tap feedback, Install) → Help (Support, Privacy, For businesses) → Sign out (danger) | — ("Save address" inside its disclosure) |
| `/app/orders` | Activity | LinkTabs Active/Past (link to Store orders as a third segment or a row) → Sections by day → rows (store thumb, status on the sub line) | — |
| `/app/orders/[id]` | Activity (record) | StatusSteps → items → SummaryList (price-breakup) → Pay buttons if due → Confirm delivery / Cancel (secondary) → Report | "Pay ₹N" only when due, otherwise "Confirm delivery" when relevant |
| `/app/plans` | Activity | lead: today's deliveries + cutoff Notice → plans (store cover thumb, days, per-day Skip) → bills (status Pill, Pay) | "Pay bill" when one is due |
| `/app/bookings` | Activity | LinkTabs Upcoming/Past → rows | — |
| `/app/bookings/[id]` | Activity (record) | StatusSteps (booking-status) → details FactList → SummaryList → actions | "Pay ₹N" if due |
| `/app/tickets` | Activity | Open/Closed Sections → rows (status Pill) | "New ticket" |
| `layout.tsx` | — | Loads Fredoka (`--font-fredoka` on the root div) so kids tone works on Explore. Replaces the TabBar internals with `AppTabBarView` (active from pathname per §4, `bagCount` = cart + Store bag). | — |

Files: `src/app/(shop)/app/{account,orders,plans,bookings,tickets}/**`, `src/app/(shop)/app/layout.tsx`, `src/app/(shop)/app/loading.tsx`; `features/consumer/components/{tab-bar,profile-form,sign-out-button,status-pill,price-breakup,plan-days,today-plans-off-control,cancel-order-button,confirm-delivery-button,page-header}.tsx`; `features/bookings/components/{booking-status,booking-buttons}.tsx`; `features/payments/components/pay-buttons.tsx`; `features/support/components/{raise-ticket-modal,report-button,ticket-status-badge}.tsx`; `features/notifications/components/notification-settings.tsx`; `features/day-changes/components/*` (household only).

### Design director (this file's owner)
`src/components/app-ui/**`, `src/app/globals.css` (app layer and font fix), `src/app/(shop)/design-kit/**`, this document. Builders who need a new shared component or variant should ask for it rather than fork a local one.

---

## 8. Definition of done (per screen)

- [ ] One template, one header, one primary action
- [ ] Only `text-ui-*`, `rounded-ui-*` and kit components; no raw sizes or radii
- [ ] At 390px: no horizontal scroll, no clipped titles, tap targets ≥44px
- [ ] Every status is a Pill with a word
- [ ] Loading skeleton, empty state and error state all present
- [ ] Keyboard: visible focus, logical order, one h1
- [ ] Screenshot checked with `bun scripts/qa/screens.ts --out after --only <route>`, once the QA session works
