import { RuxsMark } from "@/components/marketing/ruxs-mark";
import Link from "next/link";
import { ArrowRight, Mail, MessageCircle } from "lucide-react";

const mainNav = [
  { href: "/for/kids", label: "Kids" },
  { href: "/app/kids/shop", label: "RUXs Store" },
  { href: "/apply", label: "For business" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
];

const legalNav = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/refund-policy", label: "Refunds & cancellations" },
  { href: "/shipping-policy", label: "Shipping" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink antialiased selection:bg-peach">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-bg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-bg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5" aria-label="RUXs home">
            <RuxsMark className="h-9 w-9 shrink-0" alt="" aria-hidden="true" />
            <span className="text-lg font-extrabold tracking-[-0.03em] text-accent sm:text-xl">RUXs</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm font-medium text-ink/75 md:flex">
            {mainNav.map((item) => (
              <Link key={item.href} href={item.href} className="transition-colors hover:text-ink">{item.label}</Link>
            ))}
          </nav>

          <Link href="/app" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-ink px-4 text-sm font-semibold text-bg transition-colors hover:bg-[#343A33]">
            Open App <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Below md the header has room only for the logo and Open App, so the same links sit in a row that scrolls away. */}
      <nav aria-label="Main navigation" className="border-b border-line bg-bg md:hidden">
        <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 text-sm font-medium text-ink/80 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {mainNav.map((item) => (
            <li key={item.href} className="shrink-0">
              <Link href={item.href} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-control px-2.5 hover:text-ink">{item.label}</Link>
            </li>
          ))}
        </ul>
      </nav>

      <main id="main" className="flex-1">{children}</main>

      <footer className="mt-20 border-t border-line bg-surface py-12">
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <Link href="/" className="flex items-center gap-2.5" aria-label="RUXs home">
                <RuxsMark className="h-8 w-8 shrink-0" alt="" aria-hidden="true" />
                <span className="font-extrabold tracking-[-0.03em] text-accent">RUXs</span>
              </Link>
              <p className="max-w-sm text-sm leading-6 text-muted">
                Kids&apos; classes, workshops and learning kits, the RUXs Store, and neighbourhood services for everyday life — meals, water, dairy, local stores, gifts and specialists.
              </p>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">Explore RUXs</h2>
              <nav aria-label="Customer links" className="flex flex-col items-start gap-2.5 text-sm text-muted">
                <Link href="/app" className="hover:text-ink">All local services</Link>
                <Link href="/sign-in" className="hover:text-ink">Sign in</Link>
                <Link href="/app/kids" className="hover:text-ink">Kids Zone &amp; classes</Link>
                <Link href="/for/kids" className="hover:text-ink">Kids classes, workshops &amp; kits</Link>
                <Link href="/app/kids/shop" className="hover:text-ink">RUXs Store</Link>
                <Link href="/app/category/gifts" className="hover:text-ink">Gifts &amp; hampers</Link>
                <Link href="/app/category/mehndi" className="hover:text-ink">Mehndi &amp; henna</Link>
                <Link href="/pricing" className="hover:text-ink">How pricing works</Link>
                <Link href="/about#get-the-app" className="hover:text-ink">Get the Android app</Link>
              </nav>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">For local businesses</h2>
              <nav aria-label="Merchant links" className="flex flex-col items-start gap-2.5 text-sm text-muted">
                <Link href="/merchant-panel" className="inline-flex items-center gap-1 font-semibold text-ink hover:text-accent">
                  Merchant workspace <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link href="/apply" className="hover:text-ink">Apply as business</Link>
                <Link href="/for/tiffin-services" className="hover:text-ink">For tiffin kitchens</Link>
                <Link href="/for/water-suppliers" className="hover:text-ink">For water suppliers</Link>
              </nav>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">Support &amp; Contact</h2>
              <div className="flex flex-col items-start gap-2.5 text-sm text-muted">
                <a
                  href="mailto:adminruxs@gmail.com"
                  className="inline-flex items-center gap-2 hover:text-ink"
                >
                  <Mail className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>adminruxs@gmail.com</span>
                </a>
                <a
                  href="https://wa.me/919610201507"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-2 hover:text-ink"
                >
                  <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden="true" />
                  <span>
                    <strong className="block font-semibold tabular-nums text-ink">9610201507</strong>
                    <span className="text-xs text-muted">WhatsApp messages only</span>
                    <span className="sr-only"> (opens WhatsApp in a new tab)</span>
                  </span>
                </a>
              </div>
            </div>
          </div>

          <nav aria-label="Company and policies" className="border-t border-line pt-4">
            <ul className="-mx-2 flex flex-wrap text-sm text-muted">
              {legalNav.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="inline-flex min-h-11 items-center px-2 hover:text-ink">{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col items-start justify-between gap-2 text-xs text-muted sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} RUXs. All rights reserved.</span>
            <span>Each provider sets their own prices, service areas and terms.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
