import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kids classes, workshops and learning kits",
  description: "Classes, weekend workshops and learning kits for children from providers near you, reviewed by RUXs.",
  openGraph: {
    title: "RUXs Kids",
    description: "Classes, workshops and learning kits for children near you.",
  },
};

/**
 * Metadata only. Fredoka (`--font-fredoka`) is loaded once by the app layout,
 * and each page renders one screen template (HubScreen, CatalogScreen,
 * DetailScreen…) that owns the background, gutter and rhythm.
 */
export default function KidsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
