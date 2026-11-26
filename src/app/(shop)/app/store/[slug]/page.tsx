import { vendorPricing } from "@/core/pricing";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getPublicTypeDetails } from "@/features/vendor-types/queries";
import { ChevronDown, ChevronLeft, Repeat } from "lucide-react";
import { getProviderPublic } from "@/features/bookings/queries";
import { ProviderPage } from "@/features/bookings/components/provider-page";
import { formatINR } from "@/core/money";
import { isKidsVendorType } from "@/core/vendor-types";
import { getCategoryMap } from "@/features/platform/queries";
import { getMyLocation, getStore } from "@/features/consumer/queries";
import { AddToCart } from "@/features/consumer/components/add-to-cart";
import { StoreCover } from "@/features/consumer/components/store-cover";
import { VegMark } from "@/features/consumer/components/veg-mark";
import { ViewCartBar } from "@/features/consumer/components/view-cart-bar";
import { RatingBadge } from "@/features/reviews/components/rating-badge";
import { ReviewForm } from "@/features/reviews/components/review-form";
import { ReviewList } from "@/features/reviews/components/review-list";
import { canReplyToStoreReviews, getMyReviewState, getStoreReviewsPaginated } from "@/features/reviews/queries";
import { ReportStoreButton } from "@/features/support/components/report-button";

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

  const storeInfo = {
    vendorSlug: vendor.slug,
    vendorName: vendor.name,
    deliveryFeePaise: vendor.deliveryFeePaise,
    minOrderPaise: vendor.minOrderPaise,
    pricing: vendorPricing(vendor),
  };

  const ratingText = store.rating.average != null ? `${store.rating.average.toFixed(1)} (${store.rating.count})` : "New";
  const distance = store.distanceKm != null ? `${store.distanceKm < 1 ? "under 1" : store.distanceKm} km` : null;
  const hasDetails = typeDetails.highlights.length > 0 || !!vendor.description;

  return (
    <div className="pb-40">
      <div className="relative">
        {vendor.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- merchant-uploaded image host
          <img src={vendor.coverUrl} alt="" className="h-44 w-full object-cover" />
        ) : (
          <StoreCover cover={category(primary)} alt={vendor.name} className="h-44 w-full" />
        )}
        <Link
          href="/app"
          aria-label="Back to Explore"
          className="absolute left-4 top-[calc(1rem+env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </Link>
      </div>

      <div className="space-y-8 px-4 pt-4">
        <section aria-labelledby="store-name" className="space-y-1">
          <h1 id="store-name" className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-ink [text-wrap:balance]">{vendor.name}</h1>
          <p className="truncate text-[13px] text-muted tabular-nums">
            <a href="#reviews" className="rounded-sm font-semibold text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <span className="sr-only">Rating </span>
              {ratingText}
            </a>
            {" · "}
            {vendor.area}
            {distance && ` · ${distance}`}
          </p>
          <p className="text-[15px] tabular-nums text-muted">
            <span className={vendor.acceptingOrders ? "font-semibold text-good" : "font-semibold text-bad"}>{vendor.acceptingOrders ? "Open" : "Closed"}</span>
            {" · "}
            {vendor.deliveryFeePaise === 0 ? "Free delivery" : `${formatINR(vendor.deliveryFeePaise)} delivery`}
          </p>
          {!store.visible ? (
            <p className="text-[15px] font-medium text-bad">Outside your {store.searchRadiusKm} km search radius. This store doesn&apos;t deliver to you.</p>
          ) : (
            !store.inRange && <p className="text-[15px] font-medium text-warn">Outside this store&apos;s {vendor.serviceRadiusKm} km delivery area. You can browse, not order.</p>
          )}
          {vendor.description && <p className="line-clamp-3 pt-2 text-[15px] leading-relaxed text-ink">{vendor.description}</p>}
          {hasDetails && (
            <ul role="list" className="mt-3 overflow-hidden rounded-card border border-line bg-surface">
              <li>
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate">Store details</span>
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <div className="space-y-2 px-4 pb-4 text-[15px] leading-relaxed text-ink">
                    {typeDetails.highlights.length > 0 && <p>{typeDetails.highlights.join(", ")}</p>}
                    {vendor.description && <p className="whitespace-pre-line">{vendor.description}</p>}
                    <p className="text-muted">Delivers within {vendor.serviceRadiusKm} km.</p>
                  </div>
                </details>
              </li>
            </ul>
          )}
        </section>

        <section aria-labelledby="menu-heading" className="space-y-3">
          <h2 id="menu-heading" className="text-[17px] font-semibold leading-tight text-ink">Menu</h2>
          {menu.length === 0 && <p className="text-[15px] text-muted">Nothing on the menu yet. Check back soon.</p>}
          {Array.from(sections.entries()).map(([title, list]) => (
            <div key={title} className="pt-2">
              <h3 className="text-[13px] font-semibold text-muted">{title}</h3>
              <ul role="list" className="divide-y divide-line">
                {list.map((item) => {
                  const firstChip = (typeDetails.itemChips.get(item.id) ?? [])[0];
                  const line = [firstChip, item.description].filter(Boolean).join(" · ");
                  return (
                    <li key={item.id} className="flex gap-4 py-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <span className="pt-1">
                            <VegMark isVeg={item.isVeg} />
                          </span>
                          <h4 className="min-w-0 break-words text-[15px] font-semibold leading-snug text-ink">{item.name}</h4>
                        </div>
                        <p className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">{formatINR(item.pricePaise)}</p>
                        {line && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted">{line}</p>}
                        {item.depositPaise > 0 && item.assetName && (
                          <p className="mt-1 text-[13px] text-muted tabular-nums">+ {formatINR(item.depositPaise)} refundable {item.assetName} deposit on plans</p>
                        )}
                        {item.allowSubscription && item.isAvailable && store.inRange && (
                          <Link
                            href={`/app/store/${vendor.slug}/subscribe/${item.id}`}
                            className="mt-1 inline-flex min-h-11 items-center gap-1 rounded-control text-[15px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                          >
                            <Repeat className="h-4 w-4" aria-hidden="true" /> Subscribe
                            <span className="sr-only"> to {item.name}</span>
                          </Link>
                        )}
                      </div>
                      <div className="relative flex w-24 shrink-0 flex-col items-center">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- merchant-uploaded image host
                          <img src={item.imageUrl} alt="" width={96} height={96} loading="lazy" decoding="async" className="h-24 w-24 rounded-control object-cover" />
                        ) : (
                          <StoreCover cover={category(item.kind)} alt="" className="h-24 w-24 rounded-control" />
                        )}
                        {item.allowOneTime && (
                          <div className="-mt-5">
                            <AddToCart
                              store={storeInfo}
                              item={{ productId: item.id, name: item.name, unitPricePaise: item.pricePaise, isVeg: item.isVeg }}
                              disabled={!item.isAvailable || !canOrder}
                            />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>

        <section id="reviews" aria-labelledby="reviews-heading" className="scroll-mt-4 space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 id="reviews-heading" className="text-[17px] font-semibold leading-tight text-ink">Reviews</h2>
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

        <div className="flex justify-center pb-4">
          <ReportStoreButton vendorId={vendor.id} vendorName={vendor.name} />
        </div>
      </div>
      <ViewCartBar onlyFor={vendor.slug} />
    </div>
  );
}
