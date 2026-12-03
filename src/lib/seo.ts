import type { Metadata } from "next";
import { APP_URL } from "@/lib/app-url";

const BASE_URL = APP_URL;

/** Public support contacts, shown in the footer, legal pages and structured data. */
export const SUPPORT_EMAIL = "adminruxs@gmail.com";
export const SUPPORT_WHATSAPP = "9610201507";

/** The one share image for public pages (public/og.jpg, 1200x630). */
const OG_IMAGE = {
  url: `${BASE_URL}/og.jpg`,
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "RUXs: kids' classes, learning kits and everyday services from your neighbourhood",
};

interface MetadataOptions {
  title: string;
  description: string;
  path?: string;
  noIndex?: boolean;
}

export function buildMetadata({
  title,
  description,
  path = "",
  noIndex = false,
}: MetadataOptions): Metadata {
  const url = `${BASE_URL}${path}`;
  // Titles that already name RUXs skip the "| RUXs" template so the brand is not repeated.
  const namesBrand = /\bRUXs\b/.test(title);
  const socialTitle = namesBrand ? title : `${title} | RUXs`;

  return {
    title: namesBrand ? { absolute: title } : title,
    description,
    metadataBase: new URL(BASE_URL),
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: socialTitle,
      description,
      url,
      siteName: "RUXs",
      locale: "en_IN",
      type: "website",
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [OG_IMAGE.url],
    },
    robots: noIndex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-video-preview": -1,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        },
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    // Same @id as the root layout's Organization node, so the two merge into one entity.
    "@id": `${BASE_URL}/#organization`,
    name: "RUXs",
    url: BASE_URL,
    logo: `${BASE_URL}/brand/ruxs-app-icon-512.png`,
    email: SUPPORT_EMAIL,
    sameAs: ["https://github.com/playlikeboy/ruxs"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: SUPPORT_EMAIL,
      areaServed: "IN",
      availableLanguage: ["English", "Hindi"],
    },
  };
}

export function faqJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function breadcrumbsJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${BASE_URL}${item.path}`,
    })),
  };
}

/**
 * JSON for an inline <script type="application/ld+json">. JSON.stringify leaves
 * "</script>" and "<!--" intact, so any text that ever comes from a store or a
 * household could close the tag and run script; escaping "<" keeps it inert.
 */
export function jsonLdHtml(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
