import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fredoka } from "next/font/google";
import type { ReactNode } from "react";
import {
  Bell,
  CalendarCheck,
  CalendarClock,
  Clock,
  Heart,
  LifeBuoy,
  LogOut,
  MapPin,
  PackageOpen,
  Palette,
  ReceiptIndianRupee,
  Search,
  ShoppingBag,
  Sparkles,
  Ticket,
  UsersRound,
  WifiOff,
} from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { CategoryTile } from "@/components/ui/category-tile";
import { AgeLinks } from "@/components/app-ui/age-links";
import { AppButton, AppButtonLink, IconButton, IconLink } from "@/components/app-ui/button";
import { ChipLinks } from "@/components/app-ui/chip-links";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { FactList, SummaryList } from "@/components/app-ui/fact-list";
import { FeatureCard, ShortcutGrid } from "@/components/app-ui/feature-card";
import { AppField, AppInput, ChoiceCard } from "@/components/app-ui/field";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { CardGrid, CardList, MediaCard } from "@/components/app-ui/media-card";
import { MediaHero } from "@/components/app-ui/media-hero";
import { Notice } from "@/components/app-ui/notice";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { ActivityScreen, CatalogScreen, CheckoutScreen, DetailScreen, HubScreen, IdentityRow, SettingsScreen } from "@/components/app-ui/screen";
import { BrandHeader, ScreenHeader } from "@/components/app-ui/screen-header";
import { SearchField } from "@/components/app-ui/search-field";
import { Section } from "@/components/app-ui/section";
import { SkeletonList } from "@/components/app-ui/skeleton-list";
import { StatusSteps } from "@/components/app-ui/status-steps";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { AppTabBarView, type AppTabKey } from "@/components/app-ui/tab-bar-view";
import { Avatar, Thumb } from "@/components/app-ui/thumb";
import { StepperDemo } from "./_components/stepper-demo";

const fredoka = Fredoka({ subsets: ["latin"], variable: "--font-fredoka", weight: ["500", "600"] });

export const metadata: Metadata = { title: "Design kit", robots: { index: false, follow: false } };

/* Sample content for the showcase only. Prices are integer paise. */
const CLASS = { title: "Robotics for beginners", meta: "Spark Lab · Ages 8–12", price: 45000 };

function Block({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-4 space-y-4 border-t border-line pt-8">
      <div>
        <h2 id={`${id}-h`} className="text-ui-heading text-ink">
          {title}
        </h2>
        {note && <p className="mt-1 text-ui-body text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-ui-caption font-semibold uppercase tracking-[0.06em] text-muted">{title}</h3>
      {children}
    </div>
  );
}

function Swatch({ name, cls, hex }: { name: string; cls: string; hex: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className={`h-10 w-10 shrink-0 rounded-ui-control border border-line ${cls}`} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate text-ui-body font-semibold text-ink">{name}</span>
        <span className="block font-mono text-ui-caption text-muted">{hex}</span>
      </span>
    </li>
  );
}

/** A phone frame. `transform` contains the templates' fixed bars inside it. */
function Phone({ label, tab, children, height = 720 }: { label: string; tab: AppTabKey; children: ReactNode; height?: number }) {
  return (
    <figure className="space-y-2">
      <figcaption className="text-ui-caption font-semibold text-muted">{label}</figcaption>
      <div className="relative overflow-y-auto overflow-x-hidden rounded-ui-sheet border border-line bg-app-surface [transform:translateZ(0)]" style={{ height }}>
        {children}
        <AppTabBarView active={tab} bagCount={3} />
      </div>
    </figure>
  );
}

export default function DesignKitPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className={`${fredoka.variable} min-h-dvh bg-app-canvas`}>
      <main className="mx-auto max-w-md space-y-8 bg-app-surface px-4 pb-24 pt-8">
        <header className="space-y-2">
          <h1 className="text-ui-display text-ink">Household app kit</h1>
          <p className="text-ui-body text-muted">Tokens, components and the six screen templates in src/components/app-ui. Spec: docs/APP_DESIGN_SYSTEM.md. Dev only.</p>
          <nav aria-label="Kit sections">
            <ul role="list" className="flex flex-wrap gap-x-4 gap-y-1 text-ui-body font-semibold text-accent">
              {["tokens", "actions", "content", "forms", "status", "templates"].map((s) => (
                <li key={s}>
                  <a className="inline-flex min-h-11 items-center underline-offset-4 hover:underline" href={`#${s}`}>
                    {s[0]!.toUpperCase() + s.slice(1)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        {/* ── Tokens ─────────────────────────────────────────────── */}
        <Block id="tokens" title="Tokens" note="Two tones share one scale. Daily is paper and terracotta; Kids is cream, forest ink and Fredoka headings.">
          <Sub title="Daily roles">
            <ul role="list" className="grid grid-cols-2 gap-3">
              <Swatch name="Page" cls="bg-app-surface" hex="#FFFDF8" />
              <Swatch name="Surface" cls="bg-surface" hex="#FFFFFF" />
              <Swatch name="Sunken" cls="bg-sunken" hex="#F4F0E8" />
              <Swatch name="Ink" cls="bg-ink" hex="#20241F" />
              <Swatch name="Muted" cls="bg-muted" hex="#716C62" />
              <Swatch name="Primary" cls="bg-accent" hex="#BD4B2A" />
              <Swatch name="Brand" cls="bg-brand-deep" hex="#07583F" />
              <Swatch name="Highlight" cls="bg-brand-peach" hex="#FFF0E8" />
            </ul>
          </Sub>
          <Sub title="Kids roles">
            <ul role="list" className="grid grid-cols-2 gap-3">
              <Swatch name="Page" cls="bg-kids-cream" hex="#FFF7EA" />
              <Swatch name="Sunken" cls="bg-kids-sunken" hex="#F4EEE1" />
              <Swatch name="Ink / primary" cls="bg-kids-ink" hex="#174737" />
              <Swatch name="Muted" cls="bg-kids-muted" hex="#4F6F63" />
              <Swatch name="Line" cls="bg-kids-line" hex="#E2E6DE" />
              <Swatch name="Highlight" cls="bg-kids-highlight" hex="#FFE9D6" />
            </ul>
          </Sub>
          <Sub title="Status (always with a word)">
            <div className="flex flex-wrap gap-2">
              <Pill tone="good" dot>Delivered</Pill>
              <Pill tone="warn" dot>Due by 9 pm</Pill>
              <Pill tone="bad" dot>Payment failed</Pill>
              <Pill tone="info" dot>Out for delivery</Pill>
              <Pill tone="accent">New</Pill>
              <Pill>Skipped</Pill>
            </div>
          </Sub>
          <Sub title="Type scale">
            <div className="space-y-2">
              <p className="text-ui-display text-ink">Display 28/34</p>
              <p className="text-ui-heading text-ink">Heading 22/28</p>
              <p className="font-kids text-ui-heading font-semibold text-kids-ink">Kids heading 22/28</p>
              <p className="text-ui-title text-ink">Title 17/22</p>
              <p className="text-ui-body text-ink">Body 15/22 — list titles, paragraphs, buttons</p>
              <p className="text-ui-caption text-muted">Caption 13/18 — one meta line</p>
              <p className="text-ui-micro text-muted">Micro 12/16 — tab labels, badges</p>
            </div>
          </Sub>
          <Sub title="Radii and elevation">
            <div className="grid grid-cols-4 gap-3 text-center text-ui-caption text-muted">
              <div className="space-y-1">
                <div className="h-14 rounded-ui-control border border-line bg-surface" />
                Control 12
              </div>
              <div className="space-y-1">
                <div className="h-14 rounded-ui-card border border-line bg-surface" />
                Card 16
              </div>
              <div className="space-y-1">
                <div className="h-14 rounded-ui-kids border border-kids-line bg-white" />
                Kids 20
              </div>
              <div className="space-y-1">
                <div className="h-14 rounded-ui-sheet bg-surface shadow-ui-float" />
                Float 24
              </div>
            </div>
          </Sub>
        </Block>

        {/* ── Actions ────────────────────────────────────────────── */}
        <Block id="actions" title="Actions" note="One primary per screen. Daily buttons are 12px rounded terracotta; Kids buttons are forest pills.">
          <Sub title="Daily">
            <div className="flex flex-wrap gap-2">
              <AppButton>Place order</AppButton>
              <AppButton variant="secondary">Change address</AppButton>
              <AppButton variant="quiet">Skip today</AppButton>
              <AppButton pending>Paying</AppButton>
              <AppButton variant="danger" icon={LogOut}>
                Sign out
              </AppButton>
              <AppButton disabled>Sold out</AppButton>
            </div>
          </Sub>
          <Sub title="Kids">
            <div className="flex flex-wrap gap-2 rounded-ui-kids bg-kids-cream p-3">
              <AppButton tone="kids">Book a trial</AppButton>
              <AppButton tone="kids" variant="secondary">
                Add child
              </AppButton>
              <AppButton tone="kids" variant="secondary" size="sm" icon={ShoppingBag}>
                Add
              </AppButton>
            </div>
          </Sub>
          <Sub title="Icon controls (44px, labelled)">
            <div className="flex items-center gap-1">
              <IconButton label="Search" icon={Search} />
              <IconButton label="Wishlist" icon={Heart} />
              <IconLink href="#actions" label="Bag" icon={ShoppingBag} badge={3} />
              <IconLink href="#actions" label="Notifications" icon={Bell} />
            </div>
          </Sub>
          <Sub title="Header — tab root">
            <div className="-mx-4 border-y border-line">
              <ScreenHeader size="large" title="Account" />
            </div>
          </Sub>
          <Sub title="Header — bar (every other screen)">
            <div className="-mx-4 [&>header]:static">
              <ScreenHeader title="Spark Lab" subtitle="Robotics · Morabadi" back="#actions" backLabel="Back to Explore" action={<IconButton label="Share" icon={Sparkles} />} />
              <ScreenHeader tone="kids" title="Workshops" back="#actions" action={<IconLink href="#actions" label="Bag" icon={ShoppingBag} tone="kids" badge={2} />} />
            </div>
          </Sub>
          <Sub title="Explore header">
            <div className="-mx-4 border-y border-line bg-app-surface pb-3">
              <BrandHeader
                trailing={
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-ui-body font-semibold text-ink">
                    <MapPin className="h-4 w-4 text-accent" aria-hidden="true" /> Morabadi
                  </span>
                }
                search={<SearchField action="/app/search" label="Search stores and classes" placeholder="Tiffin, water, chess…" />}
              />
            </div>
          </Sub>
          <Sub title="Tab bar (Bag shows both bags' count)">
            <div className="relative -mx-4 h-[72px] [transform:translateZ(0)]">
              <AppTabBarView active="bag" bagCount={4} className="absolute" />
            </div>
          </Sub>
        </Block>

        {/* ── Content ────────────────────────────────────────────── */}
        <Block id="content" title="Content" note="One card style: flat surface, hairline, 16px (daily) or 20px (kids) corners. Images or drawn cover art, never emoji.">
          <Sub title="Section with See all + rail of tiles (kids)">
            <div className="-mx-4 bg-kids-cream px-4 py-4">
              <Section title="Classes near you" href="#content" tone="kids">
                <Rail label="Classes near you">
                  {(["stem", "arts", "music"] as const).map((th) => (
                    <RailItem key={th}>
                      <MediaCard tone="kids" href="#content" cover={<CoverArt theme={th} />} title={CLASS.title} meta={CLASS.meta} pricePaise={CLASS.price} priceUnit="per session" pill={th === "stem" ? <Pill tone="accent">New</Pill> : undefined} />
                    </RailItem>
                  ))}
                </Rail>
              </Section>
            </div>
          </Sub>
          <Sub title="Product grid (Store)">
            <CardGrid label="Products">
              <li>
                <MediaCard tone="kids" aspect="square" href="#content" cover={<CoverArt theme="kits" />} title="Solar car DIY kit" meta="Ages 8+" pricePaise={79900} mrpPaise={99900} action={<IconButton tone="kids" label="Add Solar car DIY kit to bag" icon={ShoppingBag} className="border border-kids-line bg-white" />} />
              </li>
              <li>
                <MediaCard tone="kids" aspect="square" href="#content" cover={<CoverArt theme="arts" />} title="Watercolour starter set" meta="Ages 5+" pricePaise={34900} pill={<Pill tone="warn">2 left</Pill>} action={<IconButton tone="kids" label="Add Watercolour starter set to bag" icon={ShoppingBag} className="border border-kids-line bg-white" />} />
              </li>
            </CardGrid>
          </Sub>
          <Sub title="Row cards (one-column lists)">
            <CardList label="Stores">
              <li>
                <MediaCard layout="row" href="#content" cover={<CoverArt theme="tiffin" />} title="Annapurna Kitchen" meta="Tiffin · 1.2 km · Veg" pricePaise={9000} priceUnit="per meal" pill={<Pill tone="good" dot>Open</Pill>} />
              </li>
              <li>
                <MediaCard layout="row" href="#content" cover={<CoverArt theme="water" />} title="Ganga Aqua" meta="Water cans · 0.8 km" pricePaise={4000} priceUnit="per 20 L can" pill={<Pill dot>Opens 7 am</Pill>} />
              </li>
            </CardList>
          </Sub>
          <Sub title="Feature card (one per hub)">
            <FeatureCard
              tone="kids"
              cover={<CoverArt theme="kids" />}
              title="Classes, camps and kits for your child"
              body="From local teachers reviewed by RUXs."
              action={
                <AppButtonLink tone="kids" href="#content" block>
                  Explore Kids
                </AppButtonLink>
              }
            />
          </Sub>
          <Sub title="Shortcuts">
            <ShortcutGrid label="Daily essentials">
              {[
                ["tiffin", "Tiffin"],
                ["water", "Water"],
                ["milk", "Milk"],
                ["store", "More"],
              ].map(([id, label]) => (
                <li key={id}>
                  <CategoryTile id={id!} label={label!} href="#content" />
                </li>
              ))}
            </ShortcutGrid>
          </Sub>
          <Sub title="List group">
            <ListGroup label="Your activity">
              <ListRow icon={ReceiptIndianRupee} title="Orders" sub="1 on the way" href="#content" />
              <ListRow icon={CalendarCheck} title="Plans and bills" sub="2 active plans" href="#content" />
              <ListRow media={<Thumb size="sm" cover={<CoverArt theme="kits" />} />} title="Solar car DIY kit" sub="Qty 1" trailing={<PriceTag paise={79900} />} />
              <ListRow icon={LogOut} title="Sign out" intent="danger" href="#content" chevron={false} />
            </ListGroup>
          </Sub>
          <Sub title="Facts (detail)">
            <FactList
              tone="kids"
              items={[
                { icon: UsersRound, label: "Ages", value: "8–12" },
                { icon: Clock, label: "Duration", value: "60 min" },
                { icon: MapPin, label: "Where", value: "Spark Lab, Morabadi" },
                { icon: CalendarClock, label: "When", value: "Sat and Sun, 10 am" },
              ]}
            />
          </Sub>
        </Block>

        {/* ── Forms ──────────────────────────────────────────────── */}
        <Block id="forms" title="Forms and filters" note="16px inputs, 48px tall, label above, one hint or error below.">
          <AppField label="Flat or house" htmlFor="kit-flat" hint="Shown only to the store delivering your order.">
            <AppInput id="kit-flat" defaultValue="B-204" aria-describedby="kit-flat-hint" />
          </AppField>
          <AppField label="Phone" htmlFor="kit-phone" error="Enter a 10-digit mobile number.">
            <AppInput id="kit-phone" defaultValue="98765" inputMode="numeric" aria-invalid="true" aria-describedby="kit-phone-error" />
          </AppField>
          <fieldset className="space-y-2">
            <legend className="pb-1.5 text-ui-body font-semibold text-ink">How to pay</legend>
            <ChoiceCard name="kit-pay" value="cod" title="Pay on delivery" sub="Cash or UPI to the store" defaultChecked />
            <ChoiceCard name="kit-pay" value="bill" title="Add to monthly bill" sub="Settled on the 1st" />
          </fieldset>
          <div className="flex items-center justify-between">
            <span className="text-ui-body font-semibold text-ink">Quantity</span>
            <StepperDemo />
          </div>
          <ChipLinks
            label="Topics"
            active="stem"
            tone="kids"
            items={[
              { key: "all", label: "All", href: "#forms" },
              { key: "stem", label: "STEM", href: "#forms" },
              { key: "arts", label: "Arts", href: "#forms", icon: Palette },
              { key: "music", label: "Music", href: "#forms" },
              { key: "sports", label: "Sports", href: "#forms" },
            ]}
          />
          <AgeLinks basePath="#forms" active="6-8" />
          <LinkTabs label="Bookings" active="up" items={[{ key: "up", label: "Upcoming", href: "#forms", count: 2 }, { key: "past", label: "Past", href: "#forms" }]} />
        </Block>

        {/* ── Status ─────────────────────────────────────────────── */}
        <Block id="status" title="Status, empty, error, loading">
          <Notice kind="warn" title="Today's cutoff has passed">
            Changes now apply from tomorrow.
          </Notice>
          <Notice kind="bad" title="Payment didn't go through" action={<AppButton variant="secondary" size="sm">Try again</AppButton>}>
            No money was taken.
          </Notice>
          <Notice kind="good" title="Order placed" />
          <div className="rounded-ui-card border border-line bg-surface p-4">
            <StatusSteps current={2} steps={[{ label: "Placed", when: "Today, 9:12 am" }, { label: "Accepted", when: "9:20 am" }, { label: "Out for delivery" }, { label: "Delivered" }]} />
          </div>
          <div className="rounded-ui-card border border-line bg-surface p-4">
            <StatusSteps current={1} stopped="Cancelled by the store" steps={[{ label: "Placed", when: "Yesterday" }, { label: "Accepted" }, { label: "Delivered" }]} />
          </div>
          <SummaryList
            lines={[
              { label: "Items (3)", paise: 129700 },
              { label: "Delivery", paise: 0, freeLabel: "Free" },
              { label: "Collection offer", paise: -10000 },
            ]}
            totalPaise={119700}
            note="Prices are set by each store."
          />
          <AppEmptyState framed icon={PackageOpen} title="Your bag is empty" body="Add something from a store near you or the RUXs Store." action={<AppButtonLink variant="secondary" href="#status">Explore</AppButtonLink>} />
          <AppEmptyState framed size="compact" kind="error" icon={WifiOff} title="Couldn't load classes" body="Check your connection and try again." action={<AppButton variant="secondary">Try again</AppButton>} />
          <SkeletonList variant="rows" count={2} label="Loading stores" />
          <SkeletonList variant="grid" count={2} tone="kids" label="Loading products" />
        </Block>

        {/* ── Templates ──────────────────────────────────────────── */}
        <Block id="templates" title="Screen templates" note="Every household route renders one of these six as its root.">
          <Phone label="1 · Hub — Kids home" tab="explore">
            <HubScreen
              tone="kids"
              header={<ScreenHeader tone="kids" title="Kids" back="#templates" backLabel="Back to Explore" action={<IconLink tone="kids" href="#templates" label="Bookings" icon={CalendarClock} />} />}
              lead={
                <ListGroup tone="kids" label="Next up">
                  <ListRow tone="kids" icon={CalendarCheck} title="Aarav · Chess, Sat 10 am" sub="Little Knights Academy" href="#templates" />
                </ListGroup>
              }
            >
              <SearchField tone="kids" action="#templates" label="Search classes" placeholder="Dance, chess, robotics…" />
              <Section tone="kids" title="Child's age">
                <AgeLinks basePath="#templates" />
              </Section>
              <Section tone="kids" title="Workshops and camps" href="#templates">
                <Rail label="Workshops">
                  {(["camp", "arts"] as const).map((th) => (
                    <RailItem key={th}>
                      <MediaCard tone="kids" href="#templates" cover={<CoverArt theme={th} />} title="Weekend clay camp" meta="Sat 14 Dec · Ages 6–10" pricePaise={120000} pill={<Pill tone="warn">4 seats left</Pill>} />
                    </RailItem>
                  ))}
                </Rail>
              </Section>
            </HubScreen>
          </Phone>

          <Phone label="2 · Catalog — classes" tab="explore">
            <CatalogScreen
              tone="kids"
              header={<ScreenHeader tone="kids" title="Classes" back="#templates" />}
              search={<SearchField tone="kids" action="#templates" label="Search classes" placeholder="Dance, chess, robotics…" />}
              filters={<ChipLinks tone="kids" label="Topics" active="all" items={[{ key: "all", label: "All", href: "#templates" }, { key: "stem", label: "STEM", href: "#templates" }, { key: "arts", label: "Arts", href: "#templates" }, { key: "logic", label: "Logic", href: "#templates" }]} />}
              count="8 classes"
            >
              <CardList label="Classes">
                {(["stem", "logic", "music"] as const).map((th) => (
                  <li key={th}>
                    <MediaCard tone="kids" layout="row" href="#templates" cover={<CoverArt theme={th} />} title={CLASS.title} meta={CLASS.meta} pricePaise={CLASS.price} priceUnit="per session" />
                  </li>
                ))}
              </CardList>
            </CatalogScreen>
          </Phone>

          <Phone label="3 · Detail — a class" tab="explore">
            <DetailScreen
              tone="kids"
              header={<ScreenHeader tone="kids" title={CLASS.title} titleAs="span" back="#templates" action={<IconButton tone="kids" label="Save" icon={Heart} />} />}
              hero={<MediaHero tone="kids" cover={<CoverArt theme="stem" />} pill={<Pill tone="good" dot>Safety checked</Pill>} title={CLASS.title} meta="Spark Lab · Morabadi" price={<PriceTag tone="kids" size="lg" paise={CLASS.price} unit="per session" />} />}
              action={
                <StickyActionBar tone="kids">
                  <ActionSummary tone="kids" caption="Trial session" value="₹450" />
                  <AppButton tone="kids">Book a trial</AppButton>
                </StickyActionBar>
              }
            >
              <FactList tone="kids" items={[{ icon: UsersRound, label: "Ages", value: "8–12" }, { icon: Clock, label: "Duration", value: "60 min" }]} />
              <Section tone="kids" title="About this class">
                <p className="text-ui-body text-kids-ink">Children build and code a small robot over four weeks, working in pairs with one teacher for every six.</p>
              </Section>
            </DetailScreen>
          </Phone>

          <Phone label="4 · Checkout — Bag" tab="bag">
            <CheckoutScreen
              header={<ScreenHeader size="large" title="Bag" />}
              notice={<Notice kind="info" title="Two checkouts">Local stores and the RUXs Store deliver separately.</Notice>}
              action={
                <StickyActionBar>
                  <ActionSummary caption="Annapurna Kitchen · 2 items" value="₹180" />
                  <AppButton>Place order</AppButton>
                </StickyActionBar>
              }
            >
              <Section title="Annapurna Kitchen" lead="Delivers today by 1 pm">
                <ListGroup label="Annapurna Kitchen items">
                  <ListRow media={<Thumb size="sm" cover={<CoverArt theme="tiffin" />} />} title="Veg thali" sub="₹90 each" trailing={<StepperDemo />} />
                </ListGroup>
              </Section>
              <Section title="RUXs Store">
                <ListGroup label="RUXs Store items">
                  <ListRow media={<Thumb size="sm" cover={<CoverArt theme="kits" />} />} title="Solar car DIY kit" sub="Ships in 2–4 days" trailing={<PriceTag paise={79900} />} />
                </ListGroup>
                <AppButton variant="secondary" block>
                  Check out RUXs Store · ₹799
                </AppButton>
              </Section>
            </CheckoutScreen>
          </Phone>

          <Phone label="5 · Activity — orders" tab="account">
            <ActivityScreen
              header={<ScreenHeader title="Orders" back="#templates" backLabel="Back to Account" />}
              tabs={<LinkTabs label="Orders" active="now" items={[{ key: "now", label: "Active", href: "#templates", count: 1 }, { key: "past", label: "Past", href: "#templates" }]} />}
            >
              <Section title="Today">
                <ListGroup label="Today">
                  <ListRow media={<Thumb size="sm" cover={<CoverArt theme="tiffin" />} />} title="Annapurna Kitchen" sub="2 items · ₹180" status={<Pill tone="info" dot>On the way</Pill>} href="#templates" />
                </ListGroup>
              </Section>
              <Section title="This week">
                <ListGroup label="This week">
                  <ListRow media={<Thumb size="sm" cover={<CoverArt theme="kits" />} />} title="RUXs Store" sub="1 item · ₹799" status={<Pill tone="good" dot>Delivered</Pill>} href="#templates" />
                  <ListRow media={<Thumb size="sm" cover={<CoverArt theme="water" />} />} title="Ganga Aqua" sub="2 cans · ₹80" status={<Pill tone="bad" dot>Cancelled</Pill>} href="#templates" />
                </ListGroup>
              </Section>
            </ActivityScreen>
          </Phone>

          <Phone label="6 · Settings — Account" tab="account">
            <SettingsScreen header={<ScreenHeader size="large" title="Account" />} identity={<IdentityRow avatar={<Avatar name="QA Parent" />} name="QA Parent" sub="B-204, Morabadi, Ranchi" />}>
              <Section title="Your activity">
                <ListGroup label="Your activity">
                  <ListRow icon={ReceiptIndianRupee} title="Orders" href="#templates" />
                  <ListRow icon={CalendarCheck} title="Plans and bills" href="#templates" />
                  <ListRow icon={CalendarClock} title="Bookings" href="#templates" />
                  <ListRow icon={Ticket} title="Passes" href="#templates" />
                </ListGroup>
              </Section>
              <Section title="Help">
                <ListGroup label="Help">
                  <ListRow icon={LifeBuoy} title="Help and support" href="#templates" />
                  <ListRow icon={LogOut} title="Sign out" intent="danger" href="#templates" chevron={false} />
                </ListGroup>
              </Section>
            </SettingsScreen>
          </Phone>
        </Block>
      </main>
    </div>
  );
}
