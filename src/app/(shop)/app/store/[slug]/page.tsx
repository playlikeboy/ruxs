import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Clock, MapPin, ReceiptIndianRupee, Repeat, Truck, UtensilsCrossed } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { FactList } from "@/components/app-ui/fact-list";
import { MediaHero } from "@/components/app-ui/media-hero";
import { Notice } from "@/components/app-ui/notice";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { DetailScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { Thumb } from "@/components/app-ui/thumb";
import { formatINR } from "@/core/money";
import { vendorPricing } from "@/core/pricing";
import { isKidsVendorType } from "@/core/vendor-types";
import { getProviderPublic } from "@/features/bookings/queries";
import { ProviderPage } from "@/features/bookings/components/provider-page";
import { getMyLocation, getStore } from "@/features/consumer/queries";
import { AddToCart } from "@/features/consumer/components/add-to-cart";
import { distanceLabel } from "@/features/consumer/components/store-card";
import { VegMark } from "@/features/consumer/components/veg-mark";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";
import { getCategoryMap } from "@/features/platform/queries";
import { RatingBadge } from "@/features/reviews/components/rating-badge";
import { ReviewForm } from "@/features/reviews/components/review-form";
import { ReviewList } from "@/features/reviews/components/review-list";
import { canReplyToStoreReviews, getMyReviewState, getStoreReviewsPaginated } from "@/features/reviews/queries";
import { ReportStoreButton } from "@/features/support/components/report-button";
import { getPublicTypeDetails } from "@/features/vendor-types/queries";
import { clockLabel } from "@/lib/clock";

/** Reviews shown up front; the list pages in more on request. */
const REVIEW_PAGE = 3;

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [location, category] = await Promise.all([getMyLocation(), getCategoryMap()]);
  const store = await getStore(slug, { latitude: location.latitude, longitude: location.longitude });
  if (!store) notFound();

  const { vendor, items } = store;
  // Kids academies have their own playful profile page in Kids mode.
  if (isKidsVendorType(vendor.vendorType) && vendor.vendorType !== "kids_products") redirect(`/app/kids/providers/${vendor.slug}`);
  const isBooking = vendor.businessType === "booking";
  const [reviewData, myReview, canReply, typeDetails] = await Promise.all([
    getStoreReviewsPaginated(vendor.id, 1, REVIEW_PAGE),
    getMyReviewState(vendor.id),
    canReplyToStoreReviews(vendor.slug),
    isBooking ? null : getPublicTypeDetails(vendor.id, items.map((i) => i.id)),
  ]);

  // Trainers, physiotherapists and other booking providers get a profile page, not a menu.
  if (isBooking || !typeDetails) {
    const provider = await getProviderPublic(vendor.id);
    const firstCategory = category(provider.services[0]?.category.id ?? "other");
    return (
      <ProviderPage
        vendor={vendor}
        cover={firstCategory}
        categoryLabel={Array.from(new Set(provider.services.map((x) => x.category.label))).join(" · ") || firstCategory.label}
        distanceKm={store.distanceKm}
        visible={store.visible}
        homeVisitsReach={store.inRange}
        searchRadiusKm={store.searchRadiusKm}
        rating={store.rating}
        profile={provider.profile}
        highlights={provider.highlights}
        serviceChips={provider.serviceChips}
        services={provider.services.map((x) => x.service)}
        reviews={reviewData.reviews}
        totalReviews={reviewData.total}
        myReview={myReview}
        canReply={canReply}
      />
    );
  }
  const kinds = Array.from(new Set(items.map((i) => i.kind)));
  const primary = kinds[0] ?? "other";
  const menu = items.filter((i) => i.allowOneTime || i.allowSubscription);
  const sections = new Map<string, typeof menu>();
  for (const item of menu) {
    const key = item.section || category(item.kind).label;
    sections.set(key, [...(sections.get(key) ?? []), item]);
  }
  const canOrder = vendor.acceptingOrders && store.inRange;
  const earliestCutoff = menu.map((i) => i.cutoffAt).sort()[0];

  const storeInfo = {
    vendorSlug: vendor.slug,
    vendorName: vendor.name,
    deliveryFeePaise: vendor.deliveryFeePaise,
    minOrderPaise: vendor.minOrderPaise,
    pricing: vendorPricing(vendor),
  };

  const ratingText = store.rating.average != null ? `${store.rating.average.toFixed(1)} (${store.rating.count})` : "New";
  const distance = distanceLabel(store.distanceKm);
  const about = [vendor.description, typeDetails.highlights.length > 0 ? typeDetails.highlights.join(", ") : null].filter(Boolean) as string[];

  return (
    <DetailScreen
      header={<ScreenHeader title={vendor.name} titleAs="span" back="/app" backLabel="Back to Explore" />}
      hero={
        <MediaHero
          image={vendor.coverUrl}
          cover={<CoverArt theme={primary} />}
          pill={
            vendor.acceptingOrders ? (
              <Pill tone="good" dot>
                Open
              </Pill>
            ) : (
              <Pill tone="bad" dot>
                Closed
              </Pill>
            )
          }
          title={vendor.name}
          meta={
            <p className="truncate tabular-nums">
              <a href="#reviews" className="rounded-sm font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                <span className="sr-only">Rating </span>
                {ratingText}
              </a>
              {" · "}
              {vendor.area}
              {distance && ` · ${distance}`}
            </p>
          }
        />
      }
      action={<ViewCartBar onlyFor={vendor.slug} />}
    >
      {!store.visible ? (
        <Notice kind="bad" title="Outside your search radius">
          This store is more than {store.searchRadiusKm} km away and doesn&apos;t deliver to you.
        </Notice>
      ) : (
        !store.inRange && (
          <Notice kind="warn" title="Outside this store's delivery area">
            It delivers within {vendor.serviceRadiusKm} km. You can browse, not order.
          </Notice>
        )
      )}

      <FactList
        items={[
          { icon: Truck, label: "Delivery", value: vendor.deliveryFeePaise === 0 ? "Free" : formatINR(vendor.deliveryFeePaise) },
          { icon: Clock, label: "Order by", value: earliestCutoff ? clockLabel(earliestCutoff) : "Any time" },
          { icon: ReceiptIndianRupee, label: "Min order", value: vendor.minOrderPaise > 0 ? formatINR(vendor.minOrderPaise) : "None" },
          { icon: MapPin, label: "Delivers within", value: `${vendor.serviceRadiusKm} km` },
        ]}
      />

      <Section title="Menu">
        {menu.length === 0 ? (
          <AppEmptyState framed size="compact" icon={UtensilsCrossed} title="Nothing on the menu yet" body="Check back soon." />
        ) : (
          <div className="space-y-6">
            {Array.from(sections.entries()).map(([title, list]) => (
              <Section key={title} title={title} level={3} id={`menu-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
                <ul role="list" className="divide-y divide-line overflow-hidden rounded-ui-card border border-line bg-surface">
                  {list.map((item) => {
                    const firstChip = (typeDetails.itemChips.get(item.id) ?? [])[0];
                    const line = [firstChip, item.description].filter(Boolean).join(" · ");
                    const canSubscribe = item.allowSubscription && item.isAvailable && store.inRange;
                    return (
                      <li key={item.id} className="flex gap-3 p-4">
                        <Thumb size="lg" image={item.imageUrl} cover={<CoverArt theme={item.kind} />} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start gap-2">
                            <span className="pt-[3px]">
                              <VegMark isVeg={item.isVeg} />
                            </span>
                            <h4 className="line-clamp-2 min-w-0 text-ui-body font-semibold text-ink">{item.name}</h4>
                          </div>
                          {line && <p className="mt-0.5 line-clamp-2 text-ui-caption text-muted">{line}</p>}
                          {item.depositPaise > 0 && item.assetName && (
                            <p className="mt-0.5 text-ui-caption text-muted tabular-nums">
                              + {formatINR(item.depositPaise)} refundable {item.assetName} deposit on plans
                            </p>
                          )}
                          <div className="mt-2 flex min-h-11 items-center justify-between gap-2">
                            <PriceTag paise={item.pricePaise} />
                            {item.allowOneTime && (
                              <AddToCart
                                store={storeInfo}
                                item={{ productId: item.id, name: item.name, unitPricePaise: item.pricePaise, isVeg: item.isVeg }}
                                disabled={!item.isAvailable || !canOrder}
                              />
                            )}
                          </div>
                          {canSubscribe && (
                            <Link
                              href={`/app/store/${vendor.slug}/subscribe/${item.id}`}
                              className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-ui-control px-1 text-ui-body font-semibold text-accent hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              <Repeat className="h-4 w-4" aria-hidden="true" /> Subscribe daily
                              <span className="sr-only"> to {item.name}</span>
                            </Link>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            ))}
          </div>
        )}
      </Section>

      {about.length > 0 && (
        <Section title="About">
          <div className="space-y-2 text-ui-body text-ink">
            {about.map((line) => (
              <p key={line} className="whitespace-pre-line">
                {line}
              </p>
            ))}
          </div>
        </Section>
      )}

      <section id="reviews" aria-labelledby="reviews-heading" className="scroll-mt-16 space-y-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 id="reviews-heading" className="text-ui-title text-ink">
            Reviews
          </h2>
          <RatingBadge rating={store.rating} />
        </div>
        {myReview.eligible && <ReviewForm vendorSlug={vendor.slug} initialRating={myReview.mine?.rating} initialComment={myReview.mine?.comment} />}
        <ReviewList
          reviews={reviewData.reviews}
          total={reviewData.total}
          vendorId={vendor.id}
          vendorSlug={vendor.slug}
          storeName={vendor.name}
          canReply={canReply}
          pageSize={REVIEW_PAGE}
        />
      </section>

      <div className="flex justify-center">
        <ReportStoreButton vendorId={vendor.id} vendorName={vendor.name} />
      </div>
    </DetailScreen>
  );
}
