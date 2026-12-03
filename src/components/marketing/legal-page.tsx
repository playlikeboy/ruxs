import Link from "next/link";
import type { ReactNode } from "react";
import { breadcrumbsJsonLd, jsonLdHtml, SUPPORT_EMAIL, SUPPORT_WHATSAPP } from "@/lib/seo";

/**
 * Shared shell for the policy pages (privacy, terms, refunds, shipping, contact):
 * one heading, a last-updated line, readable measure, breadcrumb JSON-LD.
 */
export function LegalPage({
  title,
  path,
  updated,
  intro,
  children,
}: {
  title: string;
  path: string;
  updated: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-10 px-4 pb-12 pt-8 text-ink sm:px-6 sm:pt-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdHtml(
            breadcrumbsJsonLd([
              { name: "Home", path: "/" },
              { name: title, path },
            ])
          ),
        }}
      />

      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-[-0.03em] sm:text-4xl">{title}</h1>
        <p className="text-sm text-muted">Last updated: {updated}</p>
        {intro ? <div className="max-w-[70ch] text-base leading-relaxed text-ink/80">{intro}</div> : null}
      </div>

      <div className="max-w-[70ch] space-y-8 text-base leading-relaxed text-ink/80 [&_a]:font-semibold [&_a]:text-accent [&_a]:underline-offset-4 [&_a:hover]:underline [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>

      <div className="border-t border-line pt-6 text-sm">
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-accent underline-offset-4 hover:underline">
          Back to RUXs home
        </Link>
      </div>
    </div>
  );
}

/** A fact only the owner can supply (legal name, address, officer). Shown as-is until filled in. */

/** Email and WhatsApp, the two public support channels. */
export function SupportContacts() {
  return (
    <>
      email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> or send a WhatsApp message to{" "}
      <a href={`https://wa.me/91${SUPPORT_WHATSAPP}`} target="_blank" rel="noopener noreferrer">
        {SUPPORT_WHATSAPP}<span className="sr-only"> (opens WhatsApp in a new tab)</span>
      </a>{" "}
      (messages only, no calls)
    </>
  );
}
