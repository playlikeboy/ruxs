import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireVendorModule } from "@/lib/auth/session";
import { canUseModule } from "@/core/vendor-types";
import { vendorNav } from "@/components/nav/vendor-nav-items";
import { MODULE_ICON } from "@/components/nav/vendor-icons";
import { PageHeader } from "@/components/ui/card";
import { TapFeedbackSwitch } from "@/components/ui/tap-feedback";
import { getServerEnv } from "@/lib/env";
import { MerchantAppCard } from "@/features/notifications/components/merchant-app-card";

export default async function MorePage({ params }: { params: Promise<{ vendor: string }> }) {
  const { vendor: slug } = await params;
  const access = await requireVendorModule(slug, "more");
  const groups = vendorNav(access.vendorType, access.role);
  const publicHref = canUseModule(access.vendorType, "kids") ? "/app/kids/providers/" + slug : "/app/store/" + slug;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader title="All tools" description={`Everything for running ${access.vendor.name}.`} />
      <MerchantAppCard vapidPublicKey={getServerEnv().VAPID_PUBLIC_KEY ?? null} testPath={`/merchant-panel/${slug}/today`} />
      <div className="rounded-card border border-line bg-surface px-4">
        <TapFeedbackSwitch />
      </div>
      {groups.map((g, i) => (
        // Index ids: group titles can repeat ("Store" twice for a store) and hold spaces.
        <section key={g.title + i} aria-labelledby={`more-group-${i}`}>
          <h2 id={`more-group-${i}`} className="mb-2 text-sm font-semibold text-muted">
            {g.title}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {g.items.map((item) => {
              const Icon = MODULE_ICON[item.module];
              return (
                <Link
                  key={item.module}
                  href={`/merchant-panel/${slug}/${item.module}`}
                  className="group flex items-center gap-3 rounded-card border border-line bg-surface p-3.5 transition-colors hover:border-accent/40"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-bg text-accent" aria-hidden="true">
                    <Icon className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink group-hover:text-accent">{item.label}</span>
                    <span className="block text-sm text-muted">{item.description}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      <Link href={publicHref} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent hover:underline">
        <ExternalLink className="h-4 w-4" aria-hidden="true" /> See your page as households see it
      </Link>
    </div>
  );
}
