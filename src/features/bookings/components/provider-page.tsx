import { Award, CalendarClock, CalendarX, Languages, MapPin, Navigation } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { FactList } from "@/components/app-ui/fact-list";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { MediaHero } from "@/components/app-ui/media-hero";
import { Notice } from "@/components/app-ui/notice";
import { Pill } from "@/components/app-ui/pill";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { DetailScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { formatINR } from "@/core/money";
import { MODE_LABEL } from "@/core/booking";
import { directionsUrl } from "@/core/maps";
import type { RatingSummary } from "@/core/ratings";
import type { CoverStyle } from "@/config/service-kinds";
import { distanceLabel } from "@/features/consumer/components/store-card";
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
  /** The first service's category; its id picks the drawn cover. */
  cover: CoverStyle & { id?: string };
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
  const distance = distanceLabel(p.distanceKm);
  const servicesWithChips = p.services.filter((s) => (p.serviceChips.get(s.id) ?? []).length > 0);
  const directions =
    p.services.some((s) => s.modes.includes("studio")) && (vendor.mapsUrl || (vendor.latitude != null && vendor.longitude != null))
      ? (vendor.mapsUrl ?? directionsUrl({ latitude: vendor.latitude!, longitude: vendor.longitude! }))
      : null;
  const about = [
    vendor.description,
    profile?.qualifications,
    profile?.specialities.length ? `Specialities: ${profile.specialities.join(", ")}` : null,
    p.highlights.length ? p.highlights.join(", ") : null,
  ].filter(Boolean) as string[];

  const facts = [
    profile?.experienceYears != null ? { icon: Award, label: "Experience", value: `${profile.experienceYears}+ years` } : null,
    profile?.languages.length ? { icon: Languages, label: "Speaks", value: profile.languages.join(", ") } : null,
    { icon: MapPin, label: "Area", value: distance ? `${vendor.area} · ${distance}` : vendor.area },
    { icon: CalendarX, label: "Free cancellation", value: `${vendor.cancelCutoffHours} h before` },
  ].filter((f): f is NonNullable<typeof f> => f != null);

  return (
    <DetailScreen
      header={<ScreenHeader title={vendor.name} titleAs="span" back="/app" backLabel="Back to Explore" />}
      hero={
        <MediaHero
          image={vendor.coverUrl}
          cover={<CoverArt theme={p.cover.id} />}
          pill={
            !p.visible || !vendor.acceptingOrders ? (
              <Pill tone="bad" dot>
                Not taking bookings
              </Pill>
            ) : (
              <Pill tone="good" dot>
                Taking bookings
              </Pill>
            )
          }
          title={vendor.name}
          meta={
            <>
              <p className="truncate tabular-nums">
                <a href="#reviews" className="rounded-sm font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  <span className="sr-only">Rating </span>
                  {ratingText}
                </a>
                {" · "}
                {p.categoryLabel}
              </p>
              {profile?.headline && <p className="mt-1 text-ui-body text-ink">{profile.headline}</p>}
            </>
          }
        />
      }
    >
      {!p.visible ? (
        <Notice kind="bad" title="Outside your search radius">
          This provider is more than {p.searchRadiusKm} km away and doesn&apos;t cover your area.
        </Notice>
      ) : (
        !vendor.acceptingOrders && <Notice kind="warn" title="Not taking bookings right now">Check back soon.</Notice>
      )}

      <FactList items={facts} />

      <Section title="Book a session">
        {p.services.length === 0 ? (
          <AppEmptyState framed size="compact" icon={CalendarClock} title="No services listed yet" body="Check back soon." />
        ) : (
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
                  icon={CalendarClock}
                  title={s.name}
                  sub={sub}
                  href={canBook ? `/app/store/${vendor.slug}/book/${s.id}` : undefined}
                  trailing={<span className="text-ui-body font-semibold text-ink tabular-nums">{formatINR(s.pricePaise)}</span>}
                />
              );
            })}
          </ListGroup>
        )}
      </Section>

      {(about.length > 0 || servicesWithChips.length > 0 || directions) && (
        <Section title="About">
          <div className="space-y-2 text-ui-body text-ink">
            {about.map((line) => (
              <p key={line} className="whitespace-pre-line">
                {line}
              </p>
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
                className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-ui-control px-1 font-semibold text-accent hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" /> Get directions
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>
        </Section>
      )}

      <section id="reviews" aria-labelledby="provider-reviews-heading" className="scroll-mt-16 space-y-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 id="provider-reviews-heading" className="text-ui-title text-ink">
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

      <div className="flex justify-center">
        <ReportStoreButton vendorId={vendor.id} vendorName={vendor.name} />
      </div>
    </DetailScreen>
  );
}
