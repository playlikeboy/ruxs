import Link from "next/link";
import { AppIcon, UiIcon } from "@/components/ui/app-icon";
import { ArrowRight, Download } from "lucide-react";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import {
  breadcrumbsJsonLd,
  buildMetadata,
  organizationJsonLd,
  jsonLdHtml,
} from "@/lib/seo";
import {
  KhataCheckIllustration,
  ScooterIllustration,
  TiffinDabbaIllustration,
  WaterCanIllustration,
} from "@/components/marketing/illustrations";
import { VideoFilm, launchFilm, merchantGuide, parentsGuide } from "@/components/marketing/video-film";

export const metadata = buildMetadata({
  title: "About RUXs — Kids' Classes, Kits and Everyday Services Near You",
  description:
    "RUXs helps families find kids' classes, workshops and learning kits, shop the RUXs Store, and set up everyday local services such as tiffin, water and milk, while giving independent merchants their own operations portal.",
  path: "/about",
});

// The Android app is built from mobile/ (see mobile/README.md). Update these with every release.
const androidApp = {
  href: "/downloads/ruxs-android.apk",
  fileName: "ruxs-android-1.0.0.apk",
  version: "1.0.0",
  size: "1 MB",
  minAndroid: "Android 8.0",
};

const principles = [
  {
    title: "Family life should be easy to organise",
    body: "From a child's dance class or robotics workshop to a regular lunch dabba or the next water can, much of family life runs through neighbourhood businesses people already trust. RUXs is building a simpler way to discover those services and choose the routine that fits your home.",
  },
  {
    title: "Local businesses keep their independence",
    body: "Each merchant manages their own catalogue, prices, delivery schedule and subscription terms. RUXs is not a one-price-fits-all catalogue: the offer and price are set by the business you choose.",
  },
  {
    title: "Customers and merchants both deserve better tools",
    body: "Customers need a clear way to understand their service and manage day-to-day changes. Merchants need dependable tools for recurring orders, delivery runs, customer balances, returnable containers and billing. RUXs brings those parts together without making the two experiences compete.",
  },
];

const features = [
  {
    title: "Kids' classes and workshops",
    text: "Find dance, music, robotics, art, chess and tutoring near you. Kids providers are reviewed by RUXs before they can take bookings.",
    illustration: <AppIcon name="kids" className="h-9 w-9 text-brand-deep" />,
    tint: "bg-mint",
  },
  {
    title: "The RUXs Store",
    text: "Our own shop for DIY kits, robotics and science kits, art and painting supplies and puzzles. Shipped across India by RUXs.",
    illustration: <AppIcon name="kids-kits" className="h-9 w-9 text-accent" />,
    tint: "bg-peach",
  },
  {
    title: "Tiffin and meal subscriptions",
    text: "Explore recurring meal routines from neighbourhood kitchens, with merchant-specific plans and prices.",
    illustration: <TiffinDabbaIllustration className="h-14 w-14" />,
    tint: "bg-peach",
  },
  {
    title: "20L water-can delivery",
    text: "Find a local supplier for a household staple and make repeat delivery part of your routine.",
    illustration: <WaterCanIllustration className="h-14 w-14" />,
    tint: "bg-sky",
  },
  {
    title: "Clear customer self-service",
    text: "Where supported by your merchant, use a private link to review your schedule, request changes and see billing.",
    illustration: <KhataCheckIllustration className="h-14 w-14" />,
    tint: "bg-mint",
  },
  {
    title: "A dedicated merchant workspace",
    text: "Independent service businesses can manage subscriptions, daily delivery operations and household accounts in one place.",
    illustration: <ScooterIllustration className="h-16 w-20" />,
    tint: "bg-butter",
  },
];

export default function AboutPage() {
  return (
    <div className="overflow-hidden pb-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdHtml([
            organizationJsonLd(),
            breadcrumbsJsonLd([
              { name: "Home", path: "/" },
              { name: "About RUXs", path: "/about" },
            ]),
          ]),
        }}
      />

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20 md:grid-cols-[1.08fr_0.92fr] md:gap-14">
        <div className="space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-peach px-3 py-1.5 text-xs font-semibold text-ink">
            <span className="h-2 w-2 rounded-full bg-good" aria-hidden="true" />
            Made for the neighbourhood
          </span>
          <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-6xl">
            Everyday life, <span className="text-accent">made a little easier.</span>
          </h1>
          <p className="max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            RUXs helps you find kids&apos; classes, workshops and learning kits, shop the RUXs Store, and set up everyday essentials like tiffin, water cans and milk from local businesses. Gifts, local stores, mehndi artists, fitness trainers and physios are here too. Behind the scenes, those businesses get a dedicated workspace to keep their service running smoothly.
          </p>
          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <ButtonLink href="/app" size="lg" className="px-6">
              Find services near me <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
            <ButtonLink href="/merchant-panel" variant="secondary" size="lg" className="px-6">
              Merchant portal
            </ButtonLink>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs font-medium text-muted">
            <span className="inline-flex items-center gap-2"><UiIcon name="check" className="h-4 w-4 text-accent" /> Merchant-set prices</span>
            <span className="inline-flex items-center gap-2"><UiIcon name="check" className="h-4 w-4 text-accent" /> Kids &amp; everyday services</span>
            <span className="inline-flex items-center gap-2"><UiIcon name="check" className="h-4 w-4 text-accent" /> Local businesses</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div aria-hidden="true" className="absolute inset-5 rotate-3 rounded-[36px] bg-peach" />
          <div className="relative rounded-[28px] border border-line bg-surface p-5 shadow-sm sm:p-7">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div>
                <p className="text-xs font-semibold text-muted">THE EVERYDAY LIST</p>
                <p className="mt-1 text-lg font-semibold tracking-tight text-ink">Good morning <UiIcon name="sun" /></p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-peach text-sm font-extrabold text-accent">R</span>
            </div>
            <div className="mt-5 flex items-center gap-4 rounded-[16px] bg-bg p-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] bg-mint"><AppIcon name="kids" className="h-8 w-8 text-brand-deep" /></div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink">A class for after school</p>
                <p className="text-xs leading-5 text-muted">Book with a reviewed provider and see the status in your bookings.</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-4 rounded-[16px] bg-bg p-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] bg-brand-peach"><TiffinDabbaIllustration className="h-14 w-14" /></div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink">A meal plan for your week</p>
                <p className="text-xs leading-5 text-muted">Choose the kitchen, plan and price that work for you.</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-4 rounded-[16px] bg-bg p-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] bg-sky"><WaterCanIllustration className="h-14 w-14" /></div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink">Water when you need it</p>
                <p className="text-xs leading-5 text-muted">Build a dependable delivery routine with a local supplier.</p>
              </div>
            </div>
            <p className="mt-4 text-center text-xs text-muted">Local services, with their own terms and prices.</p>
          </div>
        </div>
      </section>

      <section id="videos" aria-labelledby="videos-title" className="scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 id="videos-title" className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Watch and learn</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted sm:text-base">Our launch film, plus two short guides in Hindi: one for parents using the app, one for businesses joining RUXs.</p>
          <div className="mt-9">
            <VideoFilm film={launchFilm} />
            <h3 className="mt-3 text-base font-semibold text-ink">RUXs launch film</h3>
          </div>
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            <div>
              <VideoFilm film={parentsGuide} />
              <h3 className="mt-3 text-base font-semibold text-ink">For parents: using the RUXs app</h3>
              <p className="mt-1 text-sm leading-6 text-muted">Find a class by age, order a kit from the RUXs Store, use the Bag, and manage daily plans.</p>
            </div>
            <div>
              <VideoFilm film={merchantGuide} />
              <h3 className="mt-3 text-base font-semibold text-ink">For businesses: getting started</h3>
              <p className="mt-1 text-sm leading-6 text-muted">Apply, set up your storefront and menu, and run orders, plans and bills from the merchant panel.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="get-the-app" aria-labelledby="get-the-app-title" className="scroll-mt-20 border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 id="get-the-app-title" className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Get the app</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted sm:text-base">
            RUXs for Android opens the same classes, kits, orders and plans you see on ruxs.in, from an icon on your phone. It needs an internet connection.
          </p>
          <div className="mt-9 grid gap-10 md:grid-cols-2 md:gap-14">
            <div>
              <a href={androidApp.href} download={androidApp.fileName} className={buttonClass("primary", "lg", "px-6")}>
                <Download className="h-4 w-4" aria-hidden="true" /> Download for Android
              </a>
              <p className="mt-3 text-sm leading-6 text-muted">
                Version {androidApp.version} · APK, about {androidApp.size} · {androidApp.minAndroid} or newer
              </p>
              <p className="mt-1 text-sm leading-6 text-muted">Coming soon on Google Play.</p>
              <h3 className="mt-8 text-base font-semibold text-ink">How to install</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
                <li>Tap <strong className="font-semibold text-ink">Download for Android</strong>, then open the file when the download finishes.</li>
                <li>If your phone asks, allow your browser to install apps, then go back. Your phone may offer to scan the app first.</li>
                <li>Tap <strong className="font-semibold text-ink">Install</strong>, open RUXs and sign in.</li>
              </ol>
            </div>
            <div>
              <h3 className="text-base font-semibold text-ink">Or install from your browser</h3>
              <p className="mt-2 text-sm leading-6 text-muted">No download needed. This also works on iPhone and iPad.</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-muted">
                <li><strong className="font-semibold text-ink">Chrome on Android:</strong> open ruxs.in, tap the menu (⋮), then <strong className="font-semibold text-ink">Install app</strong> or <strong className="font-semibold text-ink">Add to Home screen</strong>.</li>
                <li><strong className="font-semibold text-ink">Safari on iPhone or iPad:</strong> open ruxs.in, tap Share, then <strong className="font-semibold text-ink">Add to Home Screen</strong>.</li>
              </ul>
              <p className="mt-4 text-sm leading-6 text-muted">
                Need help? <Link href="/contact" className="font-semibold text-accent underline-offset-4 hover:underline">Contact us</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-9 sm:grid-cols-3 sm:gap-10 sm:px-6 sm:py-12">
          <div><p className="text-sm font-semibold text-ink">For households</p><p className="mt-1 text-sm leading-6 text-muted">Find kids&apos; classes, learning kits and everyday services from local merchants.</p></div>
          <div><p className="text-sm font-semibold text-ink">For independent merchants</p><p className="mt-1 text-sm leading-6 text-muted">Operate your business with your own catalogue, customers and delivery routines.</p></div>
          <div><p className="text-sm font-semibold text-ink">Prices stay local</p><p className="mt-1 text-sm leading-6 text-muted">Each business sets its own rates, service areas and subscription terms.</p></div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Bring convenience home without losing the local touch.</h2>
          <p className="text-base leading-7 text-muted">We believe finding a dependable daily service should feel simple, and running a small service business should not mean drowning in messages, ledgers and spreadsheets.</p>
        </div>
        <div className="mt-12">
          {principles.map((principle) => (
            <article key={principle.title} className="border-t border-line py-7 sm:py-9">
              <div className="space-y-2">
                <h3 className="text-xl font-semibold tracking-tight text-ink">{principle.title}</h3>
                <p className="max-w-2xl text-sm leading-7 text-muted sm:text-base">{principle.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-butter">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Little routines that make a big difference.</h2>
            <p className="text-sm leading-7 text-ink/80 sm:text-base">From kids&apos; classes and kits to the essentials people order on repeat, what you see depends on who serves your area.</p>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2">
            {features.map((feature) => (
              <article key={feature.title} className="flex gap-4 rounded-card border border-line bg-surface p-5 sm:p-6">
                <div className={"flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-[14px] " + feature.tint}>
                  {feature.illustration}
                </div>
                <div className="space-y-2">
                  <h3 className="text-base font-semibold text-ink">{feature.title}</h3>
                  <p className="text-sm leading-6 text-muted">{feature.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[18px] bg-peach"><TiffinDabbaIllustration className="h-14 w-14" /></div>
        <h2 className="mx-auto mt-6 max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-5xl">Your next great local routine starts here.</h2>
        <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-muted sm:text-base">Explore classes, kits and local services for your family—or open the merchant portal if you run a neighbourhood business or teach kids.</p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <ButtonLink href="/app" size="lg" className="px-7">
            Find services near me <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/merchant-panel" variant="secondary" size="lg" className="px-7">
            Open merchant portal
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
