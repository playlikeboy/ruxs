import type { Metadata, Viewport } from "next";
import { Fredoka } from "next/font/google";
import { TapFeedback } from "@/components/ui/tap-feedback";
import { AuthProvider } from "@/components/auth/hexclave-provider";
import { Toaster } from "@/components/ui/toaster";
import { requireUser } from "@/lib/auth/session";
import { TabBar } from "@/features/consumer/components/tab-bar";

// Loaded here (not only in the Kids layout) so kids-tone sections on Explore get Fredoka too.
const fredoka = Fredoka({ subsets: ["latin"], variable: "--font-fredoka", weight: ["500", "600"] });

export const metadata: Metadata = {
  title: { default: "Explore", template: "%s · RUXs" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#FFFDF8",
  viewportFit: "cover",
};

export default async function ConsumerAppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();

  return (
    <AuthProvider>
      <div className={`${fredoka.variable} min-h-dvh bg-app-canvas`}>
        {/* One 448px column; templates own the page colour, gutter and rhythm. The bottom padding clears the 64px tab bar. */}
        <div className="relative mx-auto min-h-dvh max-w-md overflow-x-clip bg-app-surface pb-[calc(4rem+env(safe-area-inset-bottom))] text-ink antialiased sm:border-x sm:border-line">
          {children}
        </div>
        <TabBar />
      </div>
      <Toaster />
      <TapFeedback />
    </AuthProvider>
  );
}
