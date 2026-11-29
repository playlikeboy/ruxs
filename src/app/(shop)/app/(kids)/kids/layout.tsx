import type { Metadata } from "next";
import { Fredoka } from "next/font/google";

const fredoka = Fredoka({ subsets: ["latin"], variable: "--font-fredoka", weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "Kids classes, workshops and learning kits",
  description: "Classes, weekend workshops and learning kits for children from providers near you, reviewed by RUXs.",
  openGraph: {
    title: "RUXs Kids",
    description: "Classes, workshops and learning kits for children near you.",
  },
};

/**
 * Loads Fredoka for kids-tone headings and nothing else. Each page renders one
 * screen template (HubScreen, CatalogScreen, DetailScreen…) that owns the
 * background, gutter and rhythm, so the layout adds no frame of its own.
 */
export default function KidsLayout({ children }: { children: React.ReactNode }) {
  return <div className={fredoka.variable}>{children}</div>;
}
