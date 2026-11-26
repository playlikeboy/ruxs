# Household app UI spec (kids-first redesign)

Status: contract for implementers, 2026-11-26. Scope: every screen under `src/app/(shop)/app/**`.
This is a UI and information-architecture redesign only. **Do not change** server actions, queries, schemas, money rules, routes, auth or business behaviour. Every existing route keeps working. Calling an existing read query from a new place is allowed; editing it is not.

Read `DESIGN.md` and `PRODUCT.md` first. Mode: **Operate** (task first, restraint). Kids surfaces may use the Kids tokens (`kids-*`) and Fredoka (`font-kids`) for headings only.

## 0. The brief in one line

The owner says the screens are "too overwhelming". Cut density hard: **one primary action per screen, at most 4-5 sections, at most one pill per card, no emoji anywhere in UI, no hints or banners stacked on top of content, short copy, and secondary information behind "See all" or a details row.**

### Hard rules for every screen

1. **One primary action.** It is the only filled button on the screen (`actionClass(tone, "primary")`, 48px tall). Everything else is a link, a ListRow, or `actionClass(tone, "secondary")`.
2. **Max 4-5 sections** from top to bottom. A "section" is a `<Section>` or a hero. Headers and the sticky action bar do not count.
3. **No emoji** in headings, chips, controls, cards or empty states. Use Lucide icons (`h-4 w-4` inline, `h-5 w-5` in ListRow wells, `aria-hidden="true"`). `core/kids.ts` still carries `emoji` fields and `features/kids/queries.ts` still builds `badge` strings with emoji. Leave those files alone and do not render those fields.
4. **One pill per card at most** (`<Pill>`). Status is always a word plus colour. Ratings go in the meta line as text (`4.6 (12)`), or are left off the card.
5. **No `<Hint>`, no stacked banners.** One notice is allowed only when it blocks the task (for example: store closed, outside the delivery area, payment pending). Write it as one plain line in `text-warn` or `text-bad` under the title. Do not put it in a tinted box.
6. **Progressive disclosure.** Long text, policies, schedules, certificates, review lists, "in the box" and similar details go behind a native `<details>` row (pattern in §4.12) or a "See all" link.
7. **360px first.** No horizontal page overflow. Only `<Rail>` scrolls sideways. Inputs are 16px or larger (globals already enforce this). Keep `focus-visible` on everything. Touch targets are 44px or larger; primary actions are 48px.
8. **States.** Every list has a skeleton (`SkeletonList` in `loading.tsx` or a Suspense fallback), an empty state (`AppEmptyState`) and an error state (`AppEmptyState kind="error"` or the existing `error.tsx`).
9. **Copy.** Short and plain. Lead lines under titles are removed unless they carry a fact the person needs. Never mention delivery partners or agencies in household UI.
10. **No new palette, no gradients, no nested cards, no glass/backdrop blur, no decorative motion.** `CoverArt` stays static (do not pass `live`).

## 1. Inventory (before)

Counts are approximate, read from the source on 2026-11-26. "Chips" means pills, tags or badges rendered on the screen at typical data.

| Screen | Sections | Filled/primary actions | Chips & badges | Emoji | Duplicated entry points |
|---|---|---|---|---|---|
| `/app` Explore | 9 (mode switch, search, 4-col tile grid of 4 kids + ~8 daily tiles, carousel, install banner, daily plans hero, today card, kids rail, stores + filters) | 4+ (tiles, carousel CTA, install, plan actions, today toggles) | rating/New per card, plan pills, filter chips | via tiles | Kids Zone, RUXs Store, Kids classes, Learning kits tiles duplicate the Store tab and the Kids hub; Daily/Kids switch duplicates the tiles |
| `/app/kids` Kids home | 10 (mode switch, hero + search, Store card, hint, age grid, topics grid, popular classes, workshops, kits, family list, safety block) | 3 (Find, Store card, per-kit Add) | ~4 per class card (age, duration, format, rating), 2 per workshop card, 3 per kit card, "Pick a bracket" badge | age brackets, topic tiles, section titles (⭐ 🎪 📦 💛), family rows (📅 🧸 🎟️), safety (🛡️), cards (🐣 🔥 ✨ 🌿 📦) | Kids layout also stacks KidsHeader (bookings, children, cart icons) and KidsSubNav (Explore, Classes, Workshops, Shop). Kits appear 3 ways (topic tile, kits section, Store card) |
| `/app/kids/activities` | 3 + filter rows | 1 | 4 per card | 🐣 | sub-nav "Classes" and home "See all" |
| `/app/kids/workshops` | 2 | 0 | 2 per card + emoji | 🔥 ✨ 🐣 | sub-nav |
| `/app/kids/kits` | 2 | Add per card | 3 per card | 🐣 🌿 📦 | "Learning kits" tile, Topics "Kits", kits section; competes with the RUXs Store |
| `/app/kids/services/[id]` | 4 cards | 1 (book) | 3-5 tags | none | |
| `/app/kids/workshops/[id]` | 6 cards | 1 (enrol) | 2 tags | none | |
| `/app/kids/providers/[slug]` | hero card holding ~9 sub-blocks, classes, workshops, reviews | 0 | 2 trust tags + specialties tags | none | |
| `/app/kids/bookings`, `children`, `passes` | 1-2 | 1-2 | per row | none | reached from KidsHeader icons, kids home family list and Account. Trainer/physio bookings live separately at `/app/bookings` |
| `/app/kids/shop` Store home | 7+ (KidsHeader, KidsSubNav, StoreBar, title + lead, category chips, age chips, delivery line, N collection rails, Featured, New in, All products) | Add per card | discount badge, heart, rating, stock tag, discount text per card | none | three stacked navigation bars; the Orders link duplicates Account |
| `/app/kids/shop/p/[slug]` | 8 (gallery, info, skills tags, delivery list, about, box, safety, reviews + form, related) | 1 sticky | age, stock, skills tags | none | |
| `/app/kids/shop/orders/[id]` | 6 cards | 1-3 (pay, return, cancel) | status pill | none | |
| `/app/cart` | Orders/Plans buttons + checkout | 1 | | | Orders/Plans duplicate Account |
| `/app/account` | 7 (identity, 4 shortcut tiles, install card, tap switch, address form, notifications, link list, merchant card, sign out) | 3 (save address, save notifications, sign out) | | | Orders and Plans appear twice (tiles and list) |
| `/app/orders` | 2 (bookings link card, list) | 1 (empty state) | status pill per row | | "Trainer & physio bookings" card |
| `/app/plans` | 4 (today control, upcoming sessions, plans, dark balance cards) | Pay per vendor, End plan per plan | | | upcoming sessions duplicate Bookings |
| `/app/bookings` | 2 | 0 | status per row | | separate from kids bookings |
| `/app/store/[slug]` | 5 (cover, info + highlight chips + notices, menu with item chips, reviews, report) | Add per item, Subscribe per item, sticky cart | highlight chips, up to 3 chips per item, veg mark | | |
| `/app/category/[kind]` | 3 (sticky search + chips, title/radius, Kids Zone banner, list + filters) | | filter chips | | Kids Zone banner |
| `/app/search` | 2 | | chips | | |

Main problems: three stacked navigation bars on Store screens, emoji used as decoration, four to five chips per card, the same destination reachable from three or four places, and the Daily/Kids switch on top of a grid that already lists both.

## 2. Information architecture (after)

### 2.1 Tab bar (keep)

`Explore (/app)` · `Store (/app/kids/shop)` · `Cart (/app/cart)` · `Account (/app/account)`. Four tabs, no change in order or labels.

Active tab mapping (Group D, `tab-bar.tsx`), checked in this order:
1. **Account**: `/app/account`, `/app/orders`, `/app/plans`, `/app/bookings`, `/app/tickets`, `/app/kids/bookings`, `/app/kids/children`, `/app/kids/passes`, `/app/kids/shop/orders`.
2. **Store**: anything else under `/app/kids/shop`.
3. **Cart**: `/app/cart`.
4. **Explore**: everything else, including `/app/kids/**`, `/app/category/**`, `/app/search` and `/app/store/**`.

### 2.2 Where things live (one home each)

| Thing | Its one home | Reached from |
|---|---|---|
| Kids discovery (classes, workshops, topics) | `/app/kids` (Kids hub) | Explore kids hero card; Explore classes rail "See all" goes to `/app/kids/activities` |
| Kits and physical products | **RUXs Store** (`/app/kids/shop`, Store tab) | Store tab; Explore "RUXs Store" rail |
| Vendor learning kits (`/app/kids/kits`, cart-based) | stays as a route | one ListRow "Kits from local stores" at the bottom of the Kids hub, shown only when kits exist. Removed from Explore tiles, Topics and the sub-nav |
| Daily essentials (tiffin, water, milk, services) | `/app/category/[kind]` | one compact "Daily essentials" section on Explore |
| All nearby stores with filters/sort | `/app/search` (empty query now lists all nearby stores) | Explore "Stores near you" "See all" |
| Cart orders + RUXs Store orders | `/app/orders` and `/app/kids/shop/orders`, joined by `LinkTabs` "Deliveries / RUXs Store" | Account then Orders |
| Plans, today skip, dues | `/app/plans` | Account then Plans & bills; Explore "Today" row when a delivery is due today |
| Kids bookings + trainer/physio sessions | `/app/kids/bookings` and `/app/bookings`, joined by `LinkTabs` "Kids classes / Other sessions" | Account then Bookings (goes to `/app/kids/bookings` first) |
| Children | `/app/kids/children` | Account then Children; plus the existing "add a child" links inside booking forms |
| Passes | `/app/kids/passes` | Account then Passes |
| Wishlist | `/app/kids/shop/wishlist` | heart icon in the Store header |
| Store bag | `/app/kids/shop/bag` | bag icon in the Store header; one ListRow on the Cart tab |
| Help, privacy, business sign-in | `/app/tickets`, `/privacy`, `/merchant-panel/sign-in` | Account only |

Removed entry points: the Daily/Kids `ModeSwitch` (removed from both pages; the file can stay unused), the KidsHeader icons (bookings, children, cart), the `KidsSubNav`, the StoreBar "Orders" link, the Cart page Orders/Plans buttons, the Orders page "Trainer & physio bookings" card, the Plans page "Upcoming sessions" block, the Account shortcut tiles that repeat the list, the Category page "Open Kids Zone" banner, the Explore install banner (Account keeps it), and the "Kids Zone / RUXs Store / Kids classes / Learning kits" tiles.

### 2.3 Shared `LinkTabs` sets (use these exact items)

```ts
// Orders: /app/orders (Group D) and /app/kids/shop/orders (Group C)
const ORDER_TABS = [
  { key: "deliveries", label: "Deliveries", href: "/app/orders" },
  { key: "store", label: "RUXs Store", href: "/app/kids/shop/orders" },
];
// Bookings: /app/kids/bookings (Group B) and /app/bookings (Group D)
const BOOKING_TABS = [
  { key: "kids", label: "Kids classes", href: "/app/kids/bookings" },
  { key: "other", label: "Other sessions", href: "/app/bookings" },
];
```
Declare the constant locally in each page (no barrel or shared file). Use `label="Order type"` / `label="Booking type"`. Each page uses its own tone.

## 3. Screens

Format: **Purpose · Sections (top to bottom) · Primary action · Removed · Behind "See all" / details.**

### Group A: Explore, category, search, vendor store, cart

#### `/app` Explore (kids-first)
- **Purpose:** start anything. Kids lead; daily needs are one tap lower.
- **Top bar (not a section):** RUXs mark + wordmark on the left, `LocationChip` on the right; `SearchBar` under it. Keep as today, minus `ModeSwitch`.
- **Today row (conditional, not counted):** only when `todayItems.length > 0`. Show one `ListGroup` with one `ListRow`: icon `CalendarCheck`, title "Today's deliveries", sub "{n} due · change by {earliest cutoff}", href `/app/plans`. Replaces `TodayCard` and `HeroSubscriptionPlans` on this screen.
- **Sections:**
  1. **Kids hero card** (one card, not a Section): `CoverArt theme="kids"` at `h-32 w-full` (static), then `p-4`: `h2` `font-kids text-[22px] font-semibold leading-tight text-kids-ink` "Classes, camps and kits for your child"; one line `text-[15px] text-kids-ink/75` "From local teachers reviewed by RUXs."; then `Link href="/app/kids"` styled `actionClass("kids","primary","mt-4 w-full")` "Explore Kids". Card: `overflow-hidden rounded-[20px] border border-kids-ink/10 bg-white`.
  2. **Child's age**: `<Section title="Child's age" tone="kids">` + `<AgeLinks />`.
  3. **Classes near you**: `<Section title="Classes near you" href="/app/kids/activities" tone="kids">` + `<Rail label="Classes near you">` of up to 8 `<RailItem width="md"><MediaCard tone="kids" aspect="wide" cover={<CoverArt theme={a.category} />} title={a.name} meta={`${a.vendor.name} · Ages ${a.ageMin}–${a.ageMax}`} pricePaise={a.pricePaise} priceUnit="per session" href={`/app/kids/services/${a.id}`} /></RailItem>`. No pill.
  4. **RUXs Store**: `<Section title="RUXs Store" href="/app/kids/shop" tone="kids">` + Rail of up to 8 `RailItem width="sm"` `MediaCard aspect="square"` (image, name, `meta={p.ageLabel}`, price, mrp). Data: the existing `getStoreHome({ age: parseAgeBand(undefined) })`, taking `featured` first and falling back to `products`. No Add button and no heart on this rail. Hide the section when it is empty or the store is closed.
  5. **Daily essentials**: `<Section title="Daily essentials">` with a `grid grid-cols-4 gap-x-2 gap-y-4` of `CategoryTile`s for the non-kids categories (tiffin, water, milk first, then the rest; at most 8, so two rows). Then **Stores near you** as part of this section: the first 4 `StoreCard`s in a `space-y-4` list, plus a `Link` "See all stores" (`text-[15px] font-semibold text-accent`, min-h-11) to `/app/search`. When there is no location or no stores, show `AppEmptyState` (icon `MapPin` / `House`) in place of the list.
- **Banners:** `HeroCarousel` renders only when there are slides, as the last block. It is admin content, not a section of its own.
- **Primary action:** "Explore Kids".
- **Removed:** `ModeSwitch`, the kids tiles in the grid, `InstallAppPrompt`, `HeroSubscriptionPlans`, `TodayCard`, the greeting `h1` (keep an `sr-only` `h1` "Explore"), the radius picker and filters on this screen (they move to `/app/search`), the store count line.
- **Behind "See all":** classes, store, all stores.

#### `/app/category/[kind]`
- **Purpose:** compare stores for one daily category.
- **Sections:** sticky `SearchBar` + `CategoryBar` (keep); title row with `h1` (22px) + `SearchRadiusPicker` and **no** blurb or count line; `StoreFilterList`.
- **Primary action:** none (choosing a store is the action).
- **Removed:** the "Open Kids Zone" butter banner. For `kind` kids or kids-kits, show a single `ListGroup` > `ListRow` "Kids classes and kits" pointing to `/app/kids`.
- **Empty:** `AppEmptyState` with an icon from `AppIcon`'s Lucide set or `Store`.

#### `/app/search`
- **Purpose:** find a store, or browse every nearby store.
- **Sections:** sticky `SearchBar` (drop the `CategoryBar` chip row); result title "{n} results for “q”" or, with an empty query, `h1` "Stores near you"; `SearchRadiusPicker` as the trailing control; `StoreFilterList` over `listStores({ q? , latitude, longitude })`. With an empty query, call `listStores` without `q` (the same call Explore makes today).
- **Empty:** `AppEmptyState icon={SearchX}` with title "No matches" and the existing suggestion line.

#### `/app/store/[slug]` (vendor menu) and `ProviderPage`
- **Purpose:** order one-time items or start a plan from one store.
- **Sections:** (1) cover with the back button (keep); (2) identity: `h1` 22px, **one** meta line `rating · area · distance`, **one** status line "Open" (`text-good`) / "Closed" (`text-bad`) plus " · {delivery fee}". The out-of-range notice is one plain line in `text-warn` / `text-bad` with no tinted box. Description is `line-clamp-3`. Highlights move into a "Store details" `<details>` row together with the full description and the service radius. (3) **Menu**: section headings as `h3 text-[13px] font-semibold text-muted` (no uppercase tracking). Each item shows veg mark, name, price, 2-line description and thumbnail with Add. Item chips are removed from the row (the first chip may join the description line as text). "Subscribe" stays as a text link with the `Repeat` icon; the cutoff moves to the subscribe page. (4) **Reviews**: title "Reviews" with `RatingBadge` and the review form when eligible; `ReviewList pageSize={3}`. The report button stays as a quiet footer link.
- **Primary action:** the existing `ViewCartBar`.
- **`ProviderPage`** (`features/bookings/components/provider-page.tsx`, Group A): same rules. One meta line, highlights and service chips behind details, a services `ListGroup`, the first 3 reviews.
- **`book/[serviceId]` and `subscribe/[productId]`**: `ScreenHeader` bar with back to the store, the item name and price once, then the existing form. The form's submit is the primary action.

#### `/app/cart`
- **Purpose:** check out the vendor cart.
- **Sections:** `ScreenHeader size="large" title="Cart"`; one `ListGroup` > `ListRow icon={ShoppingBag} title="RUXs Store bag" sub="Kits and toys from the Store" href="/app/kids/shop/bag"` (static, no count); `Checkout`.
- **Primary action:** the Checkout pay/place button.
- **Removed:** the Orders/Plans buttons (they live in Account).

#### `/app/loading.tsx`
`SkeletonList variant="rail"` under a search-bar-sized block, then `SkeletonList variant="list" count={3}`.

### Group B: Kids hub and kids flows

#### Kids layout (`(kids)/kids/layout.tsx`)
- Keep the Fredoka font variable and `bg-kids-cream text-kids-ink`. **Remove `KidsHeader` and `KidsSubNav` from the layout.** Each page renders its own `ScreenHeader tone="kids" bleed`.
- `main`: `mx-auto max-w-3xl px-4 pb-8` (no top padding; the header provides it). Drop the extra `pb-24`, since the app layout already clears the tab bar.
- This also gives the RUXs Store (Group C) a clean slate: its layout renders the Store header.
- `kids-header.tsx` and `kids-sub-nav.tsx` may become unused. Leave the files, or reduce them to thin wrappers; do not delete exports another group imports.

#### `/app/kids` Kids hub
- **Purpose:** find a class or camp for my child.
- **Header:** `ScreenHeader tone="kids" bleed title="Kids" back="/app" backLabel="Back to Explore"`.
- **Sections:**
  1. **Search** (not a titled section): the existing GET form to `/app/kids/activities`, input `min-h-12 rounded-control` (kids: `rounded-full` is fine), with the label kept `sr-only`. The submit button "Find" is the **primary action**.
  2. **Child's age**: `<Section title="Child's age" tone="kids"><AgeLinks /></Section>`.
  3. **Topics**: Rail of `RailItem width="sm"` tiles for stem, arts, logic, sports and music (no "kits"). Each tile is a `Link` to `/app/kids/activities?topic=id` with `CoverArt theme={id}` `aspect-[4/3]` and the `shortLabel` in `text-[15px] font-semibold`, card `rounded-[20px] border border-kids-ink/10 bg-white overflow-hidden`. No emoji.
  4. **Popular classes**: `<Section title="Popular classes" href="/app/kids/activities" tone="kids">` with the first 3 `KidsActivityCard`s (the slimmed card, see below) in `space-y-3`.
  5. **Workshops and camps**: `<Section … href="/app/kids/workshops">` Rail of up to 6 `MediaCard tone="kids"` (`meta={`${w.dateLabel} · ${w.vendor.name}`}`, `pill` = seats Pill, price "per child").
- **Footer (not a section):** one `ListGroup tone="kids"` with (a) `ListRow icon={Package} title="Kits from local stores" href="/app/kids/kits"` only when `kits.length > 0`, and (b) a `<details>` row "How RUXs looks after your child" containing the four `KidsSafetyGuarantee` points as plain text lines (Lucide icons, no emoji, no tinted panel).
- **Empty (nothing nearby):** `AppEmptyState tone="kids" icon={MapPin} title="No kids classes near you yet" body="We show providers that serve your area." action={<Link className={actionClass("kids")} href="/app/account">Check my address</Link>}`.
- **Removed:** `ModeSwitch`, `Hint`, the RUXs Store link card (the Store tab and the Explore rail cover it), the age grid with emoji and taglines, the "Pick a bracket" badge, the topic count, the kits section, the "Your family" list (it moves to Account), the expanded safety panel, and emoji in section titles.

#### `KidsActivityCard` (slimmed)
Row card `rounded-[20px] border border-kids-ink/10 bg-white p-3 gap-3`: `CoverArt` at `h-20 w-20 rounded-control`; title `text-[15px] font-semibold line-clamp-2`; **one** meta line `text-[13px] text-kids-ink/75` "{vendor} · Ages {a}–{b}"; price row `PriceTag` with unit "trial session" / "per session". **Max one Pill**: "New" (tone `good`) when the provider has no reviews, otherwise none (the rating goes in the meta line as `· 4.6`). Remove the duration and format chips, the 🐣 emoji and `KidsVideoButton` (the video lives on the detail page). Keep the stretched link.

#### `KidsWorkshopCard`
Make it a `MediaCard`-shaped card: cover `aspect-[16/10]`, title, meta "{date} · {vendor}", price "per child", **one** Pill: "{n} seats left" with tone `warn` when almost full, otherwise `good`. No emoji, no video button, no rating chip.

#### `KidsKitCard`
Row card like the activity card: title, meta "{vendor} · Ages a–b", price, Add button (it stays; this page's primary action is per-item Add). Remove the non-toxic chip, the "In the box" line and all emoji. Non-toxic certification may appear as the single Pill (`good`, "Non-toxic").

#### `/app/kids/activities`
- Header `ScreenHeader tone="kids" bleed title="Classes" back="/app/kids" action={<SearchRadiusPicker …/>}`.
- `KidsActivitiesView`: search field; **one** visible chip row (topics); age and format stay behind the existing "Filters" disclosure; the result count as one `role="status"` line; the list of slimmed cards. Remove the `Hint` and the lead line.
- Empty: `AppEmptyState icon={SearchX}` "No classes match" + "Clear filters" secondary action.

#### `/app/kids/workshops`
Header "Workshops and camps", back `/app/kids`. A single-column list of `KidsWorkshopCard`. Empty: `AppEmptyState icon={Tent}`.

#### `/app/kids/kits`
Header "Kits from local stores", back `/app/kids`. A list of `KidsKitCard`. Empty: `AppEmptyState icon={Package}` "No kits near you yet" plus a secondary action "Browse the RUXs Store" linking to `/app/kids/shop`.

#### `/app/kids/services/[id]`
- **Sections:** (1) cover `h-36` (no card wrapper; full-bleed `-mx-4` is fine) then `h1 font-kids text-[22px]` and **one** facts line `text-[15px] text-kids-ink/75` "Ages 6–8 · 45 min · At the studio" (text with `·`, no tags) then `PriceTag size="lg" unit="per session, paid at the class"`; (2) `ListGroup` > `ListRow title={vendor.name} sub={`Taught by · ${area}`} href=provider`; (3) "About this class" as a `<details>` row when a description exists (show the first 3 lines visible above it with `line-clamp-3`); (4) the booking form.
- **Primary action:** the booking form's submit. When signed out: `AppEmptyState tone="kids" icon={LogIn} title="Sign in to book" action={…actionClass("kids")}`.
- **Removed:** the `KidsTag` chips and the category kicker above the title (the cover label already carries it).

#### `/app/kids/workshops/[id]`
- **Sections:** (1) cover, title, **one** Pill (seats, word + colour), facts line "Ages · dates · venue", price "per child"; (2) `ListGroup`: hosted-by row (to provider), `<details>` "Schedule ({n} sessions)", `<details>` "What's included", `<details>` "Cancellation"; (3) the enrol form.
- **Primary action:** enrol submit (signed out: sign-in empty state as above).

#### `/app/kids/providers/[slug]`
- **Sections:** (1) cover + name (`h1` 22px) + **one** Pill "Reviewed by RUXs" (`good`, `ShieldCheck` icon) when verified + one meta line "{area} · {n} years teaching"; headline as one line. When `guardianSupervisionRequired`, add one plain line (safety-critical, not a banner): "A parent or guardian stays home during home sessions." (2) **Classes** `ListGroup` (media thumb, title, sub "Category · ages", trailing price). (3) **Workshops** `ListGroup` if any. (4) **Reviews**: summary line + first 3 reviews; the rest behind `<details>` "All {n} reviews".
- **Behind details:** "About this provider" holds the review notes, qualifications, specialties (as a comma list, not tags), languages, the video embed, certificates and photos.
- **Primary action:** none (choosing a class is the action). Back: `/app/kids/activities`.

#### `/app/kids/bookings`
Header "Bookings" with back `/app/account`. `LinkTabs` BOOKING_TABS with active `kids`. `BookingsManager`: an upcoming list first; past and cancelled behind `<details>` "Past bookings". One Pill (status) per row, using the existing `BookingStatus`. Remove the "Children" header button.

#### `/app/kids/children`
Header "Children" with back `/app/account`. Keep the one privacy line (`Lock` icon). `ChildrenManager`: rows as a `ListGroup`; "Add a child" is the primary action.

#### `/app/kids/passes`
Header "Passes" with back `/app/account`. `PassesManager`: "Your passes" first (if any), then available passes. One Pill per pass at most; buy is the primary action per pass card, written as a secondary-styled button when more than one is shown.

### Group C: RUXs Store (Store tab)

#### Store layout + header (`kids/shop/layout.tsx`, `store-bag-link.tsx`)
- `StoreBar` becomes the Store's `ScreenHeader` (it is a client component and may render `ScreenHeader` from `@/components/app-ui/screen-header`). On `/app/kids/shop`, use `size="large" title="RUXs Store"`. On sub-pages, use `size="bar"` with a back link computed from the path (product goes to its category; category, collection, wishlist and bag go to `/app/kids/shop`; orders go to `/app/account`) and the page title passed by the page, or keep the title "RUXs Store" and let the page own the `h1`. Pick one and apply it to every store page.
- **Actions (max 2):** wishlist `Heart` (aria-label "Wishlist") and bag `ShoppingBag` with a count badge (aria-label "Bag, n items"). **Remove the "Orders" link.**
- Pass `bleed` because the kids layout `main` has `px-4`.

#### `/app/kids/shop` Store home
- **Sections:** (1) category chips (one horizontal row, keep `StoreCategoryChips`, no icons inside the chips if they add noise); (2) age: replace `StoreAgeFilter` styling with a `LinkTabs`-like single row (its own age bands stay; only the look changes); (3) **up to 2** collection rails plus "Featured" as a third rail (`Rail` + `RailItem width="sm"` + `StoreProductCard`); (4) "All products" 2-column grid. The closed notice is one plain line under the header.
- **Primary action:** none at page level (Add per card).
- **Removed:** the `KidsPageHeader` lead, the delivery-fee line (it moves to the product detail delivery row and the bag), the "New in" rail, the collection subtitles.

#### `StoreProductCard`
Image `aspect-square`; age `text-[13px]` meta; name 15px `line-clamp-2`; `PriceTag` (price + MRP; the "% off" text stays inside the price line, so **remove the image discount badge**); Add button. **One** Pill at most: "Only {n} left" (`warn`) or "Out of stock" (`bad`). Remove the rating line from the card. Browse pages stop passing `wishlisted`, so the heart is hidden. The wishlist page keeps passing it, so hearts show there.

#### `/app/kids/shop/[category]` and `c/[slug]`
Header (back to the store); `h1` + optional one-line description; chips (category page only); age row; sort as a single `<select>` with a visible label or the existing links in one row; the count as a `role="status"` line; the grid. Empty: `AppEmptyState tone="kids" icon={PackageOpen}` + "Show all ages" secondary action.

#### `/app/kids/shop/p/[slug]` Product
- **Sections:** (1) gallery; (2) name `h1 font-kids text-[22px]`, brand as meta, rating line (link to `#reviews`) when there are reviews, `PriceTag size="lg"`, **one** Pill (age or stock, whichever matters: stock when low/out, otherwise age), the wishlist label button; (3) `ListGroup` of `<details>` rows: "About this product", "In the box", "Skills it builds" (comma text), "Safety notes", "Delivery and returns" (the current truck/returns lines + "Inclusive of all taxes"); (4) Reviews: summary + first 3 + form when eligible, the rest behind `<details>`; (5) "You may also like" `Rail` of up to 6.
- **Primary action:** the existing sticky bar (Add to bag / Notify me). Build it with `StickyActionBar tone="kids"`.
- **Removed:** the category link above the title, the skills tag cloud, separate cards for about/box/safety, the 5-row rating histogram (keep the average + count; the histogram may sit inside the reviews details).

#### `/app/kids/shop/orders` and `orders/[id]`
- List: header "Orders" with back `/app/account`; `LinkTabs` ORDER_TABS active `store`; rows as a `ListGroup` (thumb, item name + "+n more", sub "{date} · {payment line}", trailing **one** Pill = status). The total moves into the sub line ("₹1,299 · 3 Dec").
- Detail: header with back to orders. (1) status `h1` + one Pill + order number as meta; (2) progress (keep); (3) items `ListGroup` + totals; (4) `<details>` "Delivery address" and `<details>` "Payment". **One primary action by state:** awaiting payment gives "Pay now"; delivered within the return window gives "Request return" (secondary); placed/packed gives "Cancel order" (secondary, at the bottom). Return status is a word Pill + one sentence.

#### `/app/kids/shop/bag`, `wishlist`
- Bag: header "Bag" with back to the store; no lead line; `BagCheckout` (its pay button is the primary action). Inside `BagCheckout`, collapse the address form to a summary row when an address is already filled.
- Wishlist: header "Wishlist"; the count line; the grid with hearts; empty uses `AppEmptyState icon={Heart}` + "Browse the store".
- Loading files (`loading.tsx` ×4): replace them with `SkeletonList tone="kids"` variants (`grid` for lists of products, `list` for orders).

### Group D: Account, orders, plans, bookings, tickets, tab bar

#### `/app/account`
- **Header:** `ScreenHeader size="large" title="Account"` (keep the `?next=` back behaviour: when `next` is set, use `size="bar"` with `back={next}`).
- **Sections:**
  1. Identity row: 48px avatar initial + name (17px) + email (13px muted). No card.
  2. **Your activity** `ListGroup`: Orders (`ReceiptIndianRupee`, `/app/orders`), Plans & bills (`CalendarCheck`, `/app/plans`), Bookings (`CalendarClock`, `/app/kids/bookings`), Children (`UsersRound`, `/app/kids/children`), Passes (`Ticket`, `/app/kids/passes`). No sub lines.
  3. **Settings** `ListGroup`: `<details>` "Delivery address" (sub = the saved one-line address; **open by default** when there is no profile or `next` is set) holding `ProfileForm`; `<details>` "Notifications" holding `NotificationSettings`; the `TapFeedbackSwitch` row; `InstallAppPrompt variant="card"` (renders only when installable).
  4. **More** `ListGroup`: Help and support (`LifeBuoy`, `/app/tickets`), Privacy (`Shield`, `/privacy`), For businesses (`Store`, `/merchant-panel/sign-in`, sub "Sign in to the merchant panel").
  5. Sign out (`actionClass("daily","secondary","w-full")`).
- **Primary action:** "Save address" inside the open address form; otherwise none.
- **Removed:** the 2×2 shortcut tiles, the duplicate Order history / My plans rows, the merchant promo card copy, the section lead lines.

#### `/app/orders`
Header "Orders" (bar, back `/app/account`); `LinkTabs` ORDER_TABS active `deliveries`; `ListGroup` rows: title vendor, sub "{items summary} · {date}", trailing `StatusPill` + amount stacked (`text-[13px]`). Remove the bookings card and the "Details" footer. Empty: `AppEmptyState icon={ReceiptIndianRupee}` "No orders yet" + `actionClass()` "Start exploring" linking to `/app`.

#### `/app/orders/[id]`
Header with back `/app/orders`. (1) status `h2` + `StatusPill` + the progress steps; (2) items + `PriceBreakup`; (3) `<details>` "Delivering to". One primary action by state (confirm delivery / cancel as secondary). Replace `shadow-[…]` cards with `border border-line rounded-card` (no shadow + border pairs).

#### `/app/plans`
- Header "Plans & bills" (bar, back `/app/account`, no subtitle).
- **Sections:** (1) **Due** (only when any balance > 0): `ListGroup` with one row per vendor, title "Due to {vendor}", trailing amount + `PayDuesButton`. This is the **primary action** (the first Pay button is primary, any others secondary). Replace the dark `bg-ink` cards. (2) `TodayPlansOffControl` (keep). (3) One card per plan: cover, name, "{vendor} · {qty} × {price}", `PlanDays`, then one status line "Active · change by {cutoff}" with "End plan" as a quiet link.
- **Removed:** the "Upcoming sessions" block (it lives in Bookings) and the uppercase tracked headings.
- Empty: `AppEmptyState icon={CalendarCheck}` "No plans yet" + "Find a plan" linking to `/app`.

#### `/app/bookings` and `bookings/[id]`
- List: header "Bookings" (back `/app/account`, no subtitle); `LinkTabs` BOOKING_TABS active `other`; "Upcoming" `ListGroup` (date block as `media`, title service, sub "{vendor} · {mode}", trailing `BookingStatus`); "Past" behind `<details>`. Empty: `AppEmptyState icon={CalendarClock}` + "Find a trainer" linking to `/app/category/fitness`.
- Detail: replace the dark hero card with a plain header block (service, date/time 22px, status Pill); "With" as a ListRow; one primary action by state (pay to confirm / cancel as secondary).

#### `/app/tickets`
Header "Help and support" (back `/app/account`). One primary action "New ticket" at the top (or the existing form as the first section). List as `ListGroup` with **one** Pill (status). Remove `TicketPriorityBadge` from household rows (keep the component; it is shared).

#### Tab bar (`tab-bar.tsx`)
Keep 4 tabs and the badge count. Apply the §2.1 active mapping. Keep the active treatment (brand-deep label, accent icon) but drop `bg-brand-peach` behind the active icon in favour of the stroke-weight change, so the bar stays quiet. Labels go up from 11px to `text-[12px]`, and each tab keeps `min-h-16`.

## 4. Shared component kit (`src/components/app-ui/`, owned by the design lead)

All files are Server-Component-safe (no `"use client"`, no hooks). They can also be rendered inside client components. Import each by its file path (no barrel): `import { Section } from "@/components/app-ui/section"`.

### 4.1 Tokens and scale (`tone.ts`)
- `type AppTone = "daily" | "kids"`; `TONE[tone]` gives full class strings: `page, ink, muted, heading, surface, border, divide, radius, iconWell, hover, hoverBorder, hoverInk, chevron, skeleton, focus, focusInset, bar`.
  - daily: `text-ink`, muted `text-muted`, surface `bg-surface`, border `border-line`, radius `rounded-card` (16px), bar `bg-app-surface border-line`, focus outline `accent`.
  - kids: `text-kids-ink`, muted `text-kids-ink/75` (passes 4.5:1 on white and cream; do not go lighter than /75 for text), headings `font-kids`, surface `bg-white`, border `border-kids-ink/10`, radius `rounded-[20px]`, bar `bg-kids-cream`, focus outline `kids-ink`.
- `actionClass(tone, "primary" | "secondary", extra?)`: 48px (`min-h-12`), `text-[15px] font-semibold`, `px-5`. Daily: `rounded-control bg-accent text-white`. Kids: `rounded-full bg-kids-ink text-white`. Secondary uses a bordered surface. It includes the focus ring and disabled state.
- **Type scale (only these):** 13px meta/pills · 15px body, card titles, links, buttons · 17px section titles and bar titles · 22px page titles (large header), hero headings and large prices. Weights: 600 for titles, 700 for 22px and prices. `tabular-nums` on every number.
- **Spacing (4px grid):** screen gutter `px-4`; header to first section `pt-4`; between sections `space-y-8` (32px); section title to content `space-y-3` (12px); card padding `p-3` (media) / `px-4 py-3` (rows) / `p-4` (hero); rail and grid gaps `gap-3`; inline icon gap `gap-1` to `gap-1.5`.
- **Radius:** controls and icon wells `rounded-control` (12px); cards `rounded-card` (16px) daily or `rounded-[20px]` kids; pills `rounded-full`; LinkTabs inner `rounded-[10px]`.
- **Elevation:** a hairline border only. No shadows on cards (the one exception is the LinkTabs active thumb `shadow-[0_1px_2px_…]`).

### 4.2 `ScreenHeader` (`screen-header.tsx`)
`{ title, back?, backLabel?, action?, tone?, size?: "bar" | "large", bleed?, className? }`
- `bar`: `sticky top-0 z-30 min-h-14 border-b`, a solid background (no blur), a 44px back button with `ChevronLeft`, the `h1` 17px truncated, and an action slot (at most 2 icon buttons, 44px, each with an `aria-label`).
- `large`: tab roots. `h1` 22px bold, `pt-[calc(1rem+env(safe-area-inset-top))]`, not sticky, ignores `back`.
- `bleed`: use it inside a `px-4` container (the kids layout).
- Every screen has exactly one `h1`. If a page shows its title elsewhere, it still uses ScreenHeader and does not repeat the title.

### 4.3 `Section` (`section.tsx`)
`{ title, href?, linkLabel = "See all", id?, tone?, hideTitle?, className, children }`. Renders `section[aria-labelledby]` with an `h2` at 17px and an optional "See all" link (15px accent, 44px target, with the section title appended `sr-only`). Pass `id` when two sections on a page share a title.

### 4.4 `Rail`, `RailItem` (`rail.tsx`)
`<Rail label>` is a `ul` with `-mx-4 px-4 scroll-px-4 snap-x snap-mandatory gap-3 overflow-x-auto` and a hidden scrollbar. It must sit inside a `px-4` parent. `<RailItem width="sm" | "md" | "lg">` sets 148 / 200 / 280px with `snap-start`. At 360px, `sm` shows 2 + a peek and `md` shows 1 + a large peek. Maximum 8 items per rail; link the rest with the Section's "See all".

### 4.5 `ListGroup`, `ListRow` (`list-row.tsx`)
`<ListGroup label? tone>` is a bordered, rounded `ul` with hairline dividers. `<ListRow title sub? href? icon? media? trailing? chevron? tone>` is an `li` at 56px minimum height with `px-4 py-3`, a 40px icon well (`rounded-control`), title 15px semibold, sub 13px muted (one line, truncated), one trailing item and a chevron for links. ListRow must be a child of ListGroup. For a disclosure row, see §4.12.

### 4.6 `MediaCard` (`media-card.tsx`)
`{ href, title, meta?, pricePaise?, mrpPaise?, priceUnit?, image?, cover?, pill?, action?, aspect?: "wide" | "square", tone, className }`. Image (or `cover` node such as `<CoverArt theme="…" />`), `p-3` body, 15px title (2 lines max), **one** 13px meta line, `PriceTag` and an optional `action` that sits above the stretched link (`relative z-10`; it needs its own accessible name). `pill` is one `<Pill>`, drawn at the top-left of the media. The whole card is one link, and the focus ring is drawn on the card.

### 4.7 `PriceTag` (`price-tag.tsx`)
`{ paise, mrpPaise?, unit?, size?: "sm" | "md" | "lg" (15/17/22px), tone }`. It formats integer paise with `formatINR`, shows MRP only when it is higher (struck through, `sr-only` "MRP") and adds a 13px muted unit. Never pass rupees or floats.

### 4.8 `Pill` (`pill.tsx`)
`{ tone?: "neutral" | "good" | "warn" | "bad" | "info" | "accent", children }`. 13px semibold, `px-2 py-0.5 rounded-full`, with a soft brand fill and the state ink (good = leaf + `text-good`, warn = butter + `text-warn`, bad = `bad/10` + `text-bad`, info = water + ink, accent = peach + accent). Always a word. Max one per card. No emoji.

### 4.9 `StickyActionBar` (`sticky-action-bar.tsx`)
`{ children, tone }`. Fixed above the tab bar (`bottom-[calc(4rem+env(safe-area-inset-bottom))]`), `max-w-md`, `border-t`, `px-4 py-3`, solid background. Give the page `pb-28`. Children: an optional price summary plus one `actionClass(tone)` button. Only one sticky bar per screen (on vendor pages, `ViewCartBar` plays this role).

### 4.10 `AppEmptyState` (`empty-state.tsx`)
`{ icon: LucideIcon, title, body?, action?, kind?: "empty" | "error", framed?, tone }`. A 48px icon circle, 17px title, one 15px line (max 32ch), and one action. `kind="error"` adds `role="alert"` and a red icon. `framed` draws a card. Leave it off inside an existing card. The name avoids a clash with the merchant `components/ui/empty-state.tsx`, which stays unchanged.

### 4.11 `SkeletonList` (`skeleton-list.tsx`)
`{ variant?: "list" | "rail" | "grid", count?, label?, tone }`. `role="status" aria-busy`, `animate-pulse motion-reduce:animate-none`, shaped like ListGroup rows, rail cards or the product grid.

### 4.12 Also in the kit
- `LinkTabs` (`link-tabs.tsx`): `{ label, items, active, tone }`. Sibling screens as one control. Links with `aria-current="page"`, 44px tall, 15px.
- `AgeLinks` (`age-links.tsx`): `{ basePath = "/app/kids/activities", active?, tone = "kids" }`. Four equal 48px links "3–5 · 6–8 · 9–12 · 13+" from `KIDS_AGE_BRACKETS`, with an `sr-only` "Ages … years". No emoji or taglines.
- **Disclosure row pattern** (no component; use native HTML so it works without JS), inside a `ListGroup`:
  ```tsx
  <li>
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 truncate">About this product</span>
        <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="px-4 pb-4 text-[15px] leading-relaxed">…</div>
    </details>
  </li>
  ```
  `summary` is keyboard-operable natively; the global `:focus-visible` ring applies.

### 4.13 Existing pieces to keep using
`CoverArt` (static), `StoreCover`, `CategoryTile`, `AddToCart`, `AddToBagButton`, `WishlistButton`, `StatusPill`, `BookingStatus`, `RatingBadge`, `LocationChip`, `SearchBar`, `SearchRadiusPicker`, `ViewCartBar`, `buttonClass`. **Do not restyle** `StatusPill`, `BookingStatus`, `components/ui/empty-state.tsx`, `components/ui/hint.tsx`, `TicketPriorityBadge` or `kids-listings.tsx`, because merchant and admin screens use them too. Stop using them in household UI where this spec says so. `kids-ui.tsx` is imported by Group B and Group C files, so its exports (`kidsCard`, `kidsPrimaryButton`, `kidsSecondaryButton`, `KidsPageHeader`, `KidsSection`, `KidsBackLink`, `KidsTag`, `KidsRating`) must keep their names and signatures. Prefer migrating callers to the kit over restyling them.

## 5. Ownership split (edit only your files)

Shared kit files `src/components/app-ui/*` and this spec are owned by the design lead. Ask before changing them; do not edit them yourself. A file not listed here is out of scope.

### Group A: Explore, category, search, vendor store, cart
- `src/app/(shop)/app/page.tsx`
- `src/app/(shop)/app/loading.tsx`
- `src/app/(shop)/app/category/[kind]/page.tsx`
- `src/app/(shop)/app/search/page.tsx`
- `src/app/(shop)/app/store/[slug]/page.tsx`
- `src/app/(shop)/app/store/[slug]/book/[serviceId]/page.tsx`
- `src/app/(shop)/app/store/[slug]/subscribe/[productId]/page.tsx`
- `src/app/(shop)/app/cart/page.tsx`
- `src/features/consumer/components/`: `add-to-cart.tsx`, `category-bar.tsx`, `checkout.tsx`, `hero-subscription-plans.tsx`, `location-chip.tsx`, `mode-switch.tsx`, `price-breakup.tsx`, `search-bar.tsx`, `search-radius-picker.tsx`, `store-card.tsx`, `store-cover.tsx`, `store-filter-list.tsx`, `subscribe-form.tsx`, `today-card.tsx`, `veg-mark.tsx`, `view-cart-bar.tsx`
- `src/features/bookings/components/provider-page.tsx`
- `src/components/ui/category-tile.tsx`

### Group B: Kids hub, kids flows, kids layout
- `src/app/(shop)/app/(kids)/kids/layout.tsx`
- `src/app/(shop)/app/(kids)/kids/page.tsx`
- `src/app/(shop)/app/(kids)/kids/activities/page.tsx`
- `src/app/(shop)/app/(kids)/kids/workshops/page.tsx`
- `src/app/(shop)/app/(kids)/kids/workshops/[id]/page.tsx`
- `src/app/(shop)/app/(kids)/kids/kits/page.tsx`
- `src/app/(shop)/app/(kids)/kids/providers/[slug]/page.tsx`
- `src/app/(shop)/app/(kids)/kids/services/[id]/page.tsx`
- `src/app/(shop)/app/(kids)/kids/children/page.tsx`
- `src/app/(shop)/app/(kids)/kids/bookings/page.tsx`
- `src/app/(shop)/app/(kids)/kids/passes/page.tsx`
- `src/features/kids/components/`: `kids-header.tsx`, `kids-sub-nav.tsx`, `kids-ui.tsx` (exports frozen, §4.13), `kids-activity-card.tsx`, `kids-workshop-card.tsx`, `kids-kit-card.tsx`, `kids-safety-guarantee.tsx`, `kids-category-strip.tsx`, `kids-activities-view.tsx`, `kids-video-dialog.tsx`, `children-manager.tsx`, `bookings-manager.tsx`, `passes-manager.tsx`, `service-booking-form.tsx`, `workshop-enroll-form.tsx`
- Not Group B (merchant/admin): `kids-listings.tsx`, `kids-workspace.tsx`, `kids-class-form.tsx`, `kids-workshop-form.tsx`, `admin-kids-console-manager.tsx`, `provider-booking-actions.tsx`.

### Group C: RUXs Store
- Everything under `src/app/(shop)/app/(kids)/kids/shop/**`: `layout.tsx`, `page.tsx`, `loading.tsx`, `error.tsx`, `[category]/page.tsx`, `c/[slug]/page.tsx`, `p/[slug]/page.tsx`, `p/[slug]/loading.tsx`, `bag/page.tsx`, `wishlist/page.tsx`, `wishlist/loading.tsx`, `orders/page.tsx`, `orders/loading.tsx`, `orders/[id]/page.tsx`
- Everything under `src/features/store/components/**`: `add-to-bag-button.tsx`, `address-store.ts`, `bag-checkout.tsx`, `bag-store.ts`, `product-gallery.tsx`, `review-form.tsx`, `stock-alert-button.tsx`, `store-bag-link.tsx`, `store-filters.tsx`, `store-order-actions.tsx`, `store-product-card.tsx`, `store-rating.tsx`, `store-status.tsx`, `use-store-razorpay.ts`, `wishlist-button.tsx` (behaviour in `*-store.ts` and `use-store-razorpay.ts` must not change)

### Group D: Account, orders, plans, bookings, tickets, tab bar
- `src/app/(shop)/app/account/page.tsx`
- `src/app/(shop)/app/orders/page.tsx`
- `src/app/(shop)/app/orders/[id]/page.tsx`
- `src/app/(shop)/app/plans/page.tsx`
- `src/app/(shop)/app/bookings/page.tsx`
- `src/app/(shop)/app/bookings/[id]/page.tsx`
- `src/app/(shop)/app/tickets/page.tsx`
- `src/features/consumer/components/`: `tab-bar.tsx`, `page-header.tsx`, `plan-days.tsx`, `today-plans-off-control.tsx`, `profile-form.tsx`, `sign-out-button.tsx`, `cancel-order-button.tsx`, `confirm-delivery-button.tsx`, `cart-store.ts` (read-only: do not change behaviour)
- `src/app/(shop)/app/layout.tsx` (only if needed for the tab bar; keep `requireUser()`, providers and the safe-area padding)

### Coordination notes
- Group B removes `KidsHeader`/`KidsSubNav` from the kids layout. Group C's `StoreBar` then becomes the only header on Store screens. Until both land, a Store page may briefly show two headers or none; that is expected.
- `LinkTabs` pairs span groups (orders: C + D; bookings: B + D). Use the exact items in §2.3.
- Do not touch git state. Run `bun run typecheck` and `bunx eslint <your files>` before handing back. Do not claim a browser or visual check unless you ran one.

## 6. Acceptance checklist (per screen)
- [ ] One `h1`, one filled primary action, at most 5 sections.
- [ ] No emoji rendered. No `Hint`. At most one Pill per card. Status = word + colour.
- [ ] Secondary info behind "See all" or a `<details>` row.
- [ ] 360px: no horizontal page scroll; long names truncate or clamp; only Rails scroll sideways.
- [ ] Focus visible on every link, button and summary; icon-only controls have `aria-label`.
- [ ] Skeleton, empty and error states exist.
- [ ] Money via `formatINR` / `PriceTag` from integer paise; no server action, query, schema or route behaviour changed.
