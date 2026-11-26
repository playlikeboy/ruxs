import Link from "next/link";
import { CalendarClock, ChevronDown, ChevronLeft, Navigation } from "lucide-react";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { formatINR } from "@/core/money";
import { MODE_LABEL } from "@/core/booking";
import { directionsUrl } from "@/core/maps";
import type { RatingSummary } from "@/core/ratings";
import type { CoverStyle } from "@/config/service-kinds";
import { StoreCover } from "@/features/consumer/components/store-cover";
import { RatingBadge } from "@/features/reviews/components/rating-badge";
import { ReviewForm } from "@/features/reviews/components/review-form";
import { ReviewList, type ReviewItem } from "@/features/reviews/components/review-list";
import { ReportStoreButton } from "@/features/support/components/report-button";

export interface ProviderPageProps {
  vendor: {
    id: string;
    slug: string;
    name: string;
    area: string;
    city: string;
    description: string | null;
    coverUrl: string | null;
    acceptingOrders: boolean;
    serviceRadiusKm: number;
    cancelCutoffHours: number;
    mapsUrl: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  cover: CoverStyle;
  categoryLabel: string;
  distanceKm: number | null;
  visible: boolean;
  homeVisitsReach: boolean;
  searchRadiusKm: number;
  rating: RatingSummary;
  profile: { headline: string | null; qualifications: string | null; experienceYears: number | null; specialities: string[]; languages: string[]; gender: string | null } | null;
  highlights: string[];
  serviceChips: Map<string, string[]>;
  services: { id: string; name: string; description: string | null; durationMinutes: number; pricePaise: number; modes: string[]; isActive: boolean }[];
  reviews: ReviewItem[];
  totalReviews?: number;
  myReview: { eligible: boolean; mine: { rating: number; comment: string | null } | null };
  canReply?: boolean;
}

/** Public page for a trainer, physiotherapist or any booking provider. Not a menu: a profile with bookable sessions. */
export function ProviderPage(p: ProviderPageProps) {
  const { vendor, profile } = p;
  const ratingText = p.rating.average != null ? `${p.rating.average.toFixed(1)} (${p.rating.count})` : "New";
  const distance = p.distanceKm != null ? `${p.distanceKm < 1 ? "under 1" : p.distanceKm} km` : null;
  const servicesWithChips = p.services.filter((s) => (p.serviceChips.get(s.id) ?? []).length > 0);
  const directions =
    p.services.some((s) => s.modes.includes("studio")) && (vendor.mapsUrl || (vendor.latitude != null && vendor.longitude != null))
      ? (vendor.mapsUrl ?? directionsUrl({ latitude: vendor.latitude!, longitude: vendor.longitude! }))
      : null;
  const facts = [
    profile?.experienceYears != null && `${profile.experienceYears}+ years experience`,
    profile?.qualifications,
    profile?.languages.length ? `Speaks ${profile.languages.join(", ")}` : null,
    profile?.specialities.length ? `Specialities: ${profile.specialities.join(", ")}` : null,
    p.highlights.length ? p.highlights.join(", ") : null,
  ].filter(Boolean) as string[];
  const hasDetails = facts.length > 0 || !!vendor.description || servicesWithChips.length > 0 || !!directions;

  return (
    <div className="pb-24">
      <div className="relative">
        <StoreCover cover={p.cover} alt={vendor.name} className="aspect-[16/9] w-full" />
        <Link
          href="/app"
          aria-label="Back to Explore"
          className="absolute left-4 top-[calc(1rem+env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </Link>
      </div>

      <div className="space-y-8 px-4 pt-4">
        <section aria-labelledby="provider-name" className="space-y-1">
          <h1 id="provider-name" className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink [text-wrap:balance]">
            {vendor.name}
          </h1>
          <p className="truncate text-[13px] text-muted tabular-nums">
            <a href="#reviews" className="rounded-sm font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <span className="sr-only">Rating </span>
              {ratingText}
            </a>
            {" · "}
            {p.categoryLabel} · {vendor.area}
            {distance && ` · ${distance}`}
          </p>
          {profile?.headline && <p className="text-[15px] text-ink">{profile.headline}</p>}
          {!p.visible ? (
            <p className="text-[15px] font-medium text-bad">Outside your {p.searchRadiusKm} km search radius. This provider doesn&apos;t cover your area.</p>
          ) : (
            !vendor.acceptingOrders && <p className="text-[15px] font-medium text-warn">Not taking bookings right now.</p>
          )}
          {hasDetails && (
            <ul role="list" className="mt-3 overflow-hidden rounded-card border border-line bg-surface">
              <li>
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate">About this provider</span>
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <div className="space-y-2 px-4 pb-4 text-[15px] leading-relaxed text-ink">
                    {vendor.description && <p className="whitespace-pre-line">{vendor.description}</p>}
                    {facts.map((f) => (
                      <p key={f}>{f}</p>
                    ))}
                    {servicesWithChips.map((s) => (
                      <p key={s.id}>
                        <span className="font-semibold">{s.name}:</span> {(p.serviceChips.get(s.id) ?? []).join(", ")}
                      </p>
                    ))}
                    {directions && (
                      <a
                        href={directions}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-control font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <Navigation className="h-4 w-4" aria-hidden="true" /> Get directions
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )}
                  </div>
                </details>
              </li>
            </ul>
          )}
        </section>

        <section aria-labelledby="services-heading" className="space-y-3">
          <h2 id="services-heading" className="text-[17px] font-semibold leading-tight text-ink">
            Book a session
          </h2>
          {p.services.length === 0 ? (
            <AppEmptyState framed icon={CalendarClock} title="No services listed yet" />
          ) : (
            <>
              <ListGroup label="Services">
                {p.services.map((s) => {
                  const bookable = s.isActive && vendor.acceptingOrders && p.visible;
                  const homeOnly = s.modes.length === 1 && s.modes[0] === "home";
                  const canBook = bookable && !(homeOnly && !p.homeVisitsReach);
                  const modes = s.modes.map((m) => MODE_LABEL[m] ?? m).join(", ");
                  const sub = canBook
                    ? [`${s.durationMinutes} min`, modes].filter(Boolean).join(" · ")
                    : homeOnly && !p.homeVisitsReach && p.visible
                      ? `Home visits within ${vendor.serviceRadiusKm} km only`
                      : "Unavailable";
                  return (
                    <ListRow
                      key={s.id}
                      title={s.name}
                      sub={sub}
                      href={canBook ? `/app/store/${vendor.slug}/book/${s.id}` : undefined}
                      trailing={<span className="text-[15px] font-semibold text-ink tabular-nums">{formatINR(s.pricePaise)}</span>}
                    />
                  );
                })}
              </ListGroup>
              <p className="text-[13px] text-muted tabular-nums">Free cancellation up to {vendor.cancelCutoffHours} h before.</p>
            </>
          )}
        </section>

        <section id="reviews" aria-labelledby="provider-reviews-heading" className="scroll-mt-4 space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 id="provider-reviews-heading" className="text-[17px] font-semibold leading-tight text-ink">
              Reviews
            </h2>
            <RatingBadge rating={p.rating} />
          </div>
          {p.myReview.eligible && <ReviewForm vendorSlug={vendor.slug} initialRating={p.myReview.mine?.rating} initialComment={p.myReview.mine?.comment} />}
          <ReviewList
            reviews={p.reviews.slice(0, 3)}
            total={p.totalReviews}
            vendorId={vendor.id}
            vendorSlug={vendor.slug}
            storeName={vendor.name}
            canReply={p.canReply}
            pageSize={3}
          />
        </section>

        <div className="flex justify-center pb-4">
          <ReportStoreButton vendorId={vendor.id} vendorName={vendor.name} />
        </div>
      </div>
    </div>
  );
}
