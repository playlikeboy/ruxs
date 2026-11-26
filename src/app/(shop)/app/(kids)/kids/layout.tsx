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

export default function KidsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${fredoka.variable} min-h-dvh bg-kids-cream text-kids-ink`}>
      {/* Each page renders its own ScreenHeader (bleed), so the layout adds no chrome. */}
      <main className="mx-auto max-w-3xl px-4 pb-8">{children}</main>
    </div>
  );
}
