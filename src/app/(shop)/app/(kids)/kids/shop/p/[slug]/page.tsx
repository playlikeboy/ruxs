import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { getMyStoreProductState, getStoreProduct, getPublicStoreSettings } from "@/features/store/queries";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { ProductGallery } from "@/features/store/components/product-gallery";
import { AddToBagButton } from "@/features/store/components/add-to-bag-button";
import { StorePrice, StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreClosedNotice } from "@/features/store/components/store-filters";
import { StoreRatingLine, StoreStars } from "@/features/store/components/store-rating";
import { WishlistButton } from "@/features/store/components/wishlist-button";
import { StockAlertButton } from "@/features/store/components/stock-alert-button";
import { ReviewForm } from "@/features/store/components/review-form";
import { Section } from "@/components/app-ui/section";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { ListGroup } from "@/components/app-ui/list-row";
import { Pill } from "@/components/app-ui/pill";
import { StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { formatINR } from "@/core/money";
import type { StoreReviewView } from "@/features/store/types";

const reviewDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getStoreProduct(slug);
  if (!product) return { title: "Product not found" };
  return {
    title: `${product.name} · RUXs Store`,
    description: product.tagline || `${product.name} for ages ${product.ageLabel}, from the RUXs Store.`,
  };
}

/** A disclosure row inside a ListGroup (native details, works without JS). */
function DetailsRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/40 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="px-4 pb-4 text-[15px] leading-relaxed text-kids-ink/75">{children}</div>
      </details>
    </li>
  );
}

function ReviewItem({ r }: { r: StoreReviewView }) {
  return (
    <li className="py-3">
      <p className="flex items-center gap-2">
        <StoreStars value={r.rating} />
        <span className="sr-only">{r.rating} out of 5</span>
      </p>
      {r.title && <p className="mt-1 text-[15px] font-semibold">{r.title}</p>}
      {r.body && <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-[15px] leading-relaxed text-kids-ink/75">{r.body}</p>}
      <p className="mt-1 text-[13px] text-kids-ink/75">
        {r.authorName} · <time dateTime={r.createdAt.toISOString()}>{reviewDate.format(r.createdAt)}</time>
      </p>
    </li>
  );
}

export default async function StoreProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, settings] = await Promise.all([getStoreProduct(slug), getPublicStoreSettings()]);
  if (!product) notFound();
  const mine = await getMyStoreProductState(product.id);
  const soldOut = product.stock.maxQty <= 0;
  const { rating, reviews } = product;
  const hasReviews = rating.count > 0 && rating.average != null;
  const categoryHref = `/app/kids/shop/${product.category.id}`;
  // One pill: stock when it matters, otherwise the age range.
  const pill = soldOut ? (
    <Pill tone="bad">Out of stock</Pill>
  ) : product.stock.kind === "low" ? (
    <Pill tone="warn">{product.stock.label}</Pill>
  ) : (
    <Pill tone="info">Ages {product.ageLabel}</Pill>
  );
  const deliveryLine =
    settings.serviceability === "geofence"
      ? `Delivering in ${settings.serviceCity} for now. ${
          settings.deliveryFeePaise === 0
            ? "Free delivery."
            : settings.freeDeliveryAbovePaise != null
              ? `Delivery ${formatINR(settings.deliveryFeePaise)}, free above ${formatINR(settings.freeDeliveryAbovePaise)}.`
              : `Delivery ${formatINR(settings.deliveryFeePaise)}.`
        }`
      : "Shipped by RUXs across India. Delivery time and charge are shown at checkout for your PIN code.";
  const firstReviews = reviews.slice(0, 3);
  const moreReviews = reviews.slice(3);

  return (
    <>
      <StoreBar title={product.category.name} back={categoryHref} backLabel={`Back to ${product.category.name}`} titleIsHeading={false} />
      <div className="space-y-8 pb-28 pt-4">
        <div className="grid gap-5 sm:grid-cols-2">
          <ProductGallery images={product.images} name={product.name} />

          <section aria-labelledby="product-title" className="min-w-0">
            <div>{pill}</div>
            <h1 id="product-title" className="mt-2 break-words font-kids text-[22px] font-semibold leading-tight tracking-[-0.01em] [text-wrap:balance]">
              {product.name}
            </h1>
            {(product.brand || hasReviews) && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-kids-ink/75">
                {product.brand && <span>by {product.brand}</span>}
                {hasReviews && (
                  <a
                    href="#reviews"
                    className="inline-flex min-h-11 items-center rounded-full underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
                  >
                    <StoreRatingLine rating={rating} />
                  </a>
                )}
              </div>
            )}
            {product.tagline && <p className="mt-2 line-clamp-2 text-[15px] leading-snug text-kids-ink/75">{product.tagline}</p>}
            <div className="mt-3">
              <StorePrice pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} discountPercent={product.discountPercent} size="lg" />
            </div>
            <div className="mt-4">
              <WishlistButton productId={product.id} name={product.name} wishlisted={mine.wishlisted} variant="label" />
            </div>
            {!settings.isOpen && (
              <div className="mt-4">
                <StoreClosedNotice message={settings.closedMessage} />
              </div>
            )}
          </section>
        </div>

        <ListGroup label="Product details" tone="kids">
          {product.description && (
            <DetailsRow title="About this product">
              <p className="whitespace-pre-line">{product.description}</p>
            </DetailsRow>
          )}
          {product.boxContents.length > 0 && (
            <DetailsRow title="In the box">
              <ul className="list-disc space-y-1 pl-5 marker:text-kids-ink/40">
                {product.boxContents.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </DetailsRow>
          )}
          {product.skills.length > 0 && (
            <DetailsRow title="Skills it builds">
              <p>{product.skills.join(", ")}</p>
            </DetailsRow>
          )}
          {product.safetyNotes && (
            <DetailsRow title="Safety notes">
              <p className="whitespace-pre-line">{product.safetyNotes}</p>
            </DetailsRow>
          )}
          <DetailsRow title="Delivery and returns">
            <ul className="space-y-1.5">
              <li>
                {deliveryLine}
                {settings.codEnabled ? " Pay online, or on delivery where available." : " Pay online."}
              </li>
              {settings.returnWindowDays > 0 && (
                <li>
                  Returns can be requested within {settings.returnWindowDays} {settings.returnWindowDays === 1 ? "day" : "days"} of delivery.
                </li>
              )}
              <li>Inclusive of all taxes.</li>
            </ul>
          </DetailsRow>
        </ListGroup>

        <section id="reviews" aria-labelledby="product-reviews" className="scroll-mt-16 space-y-3">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
            <h2 id="product-reviews" className="font-kids text-[17px] font-semibold leading-tight">
              Reviews
            </h2>
            {hasReviews && (
              <p className="flex items-center gap-2 text-[13px] text-kids-ink/75">
                <StoreStars value={rating.average!} className="h-3.5 w-3.5" />
                <span className="font-semibold tabular-nums text-kids-ink">{rating.average!.toFixed(1)}</span>
                <span className="sr-only">out of 5,</span>
                <span className="tabular-nums">
                  {rating.count} {rating.count === 1 ? "review" : "reviews"}
                </span>
              </p>
            )}
          </div>
          {!hasReviews && <p className="text-[15px] text-kids-ink/75">No reviews yet.</p>}
          {(mine.canReview || mine.myReview) && <ReviewForm productId={product.id} canReview={mine.canReview} myReview={mine.myReview} />}
          {firstReviews.length > 0 && (
            <ul role="list" className="divide-y divide-kids-ink/10 rounded-[20px] border border-kids-ink/10 bg-white px-4">
              {firstReviews.map((r) => (
                <ReviewItem key={r.id} r={r} />
              ))}
            </ul>
          )}
          {moreReviews.length > 0 && (
            <ListGroup tone="kids">
              <DetailsRow title={`All ${reviews.length} reviews`}>
                <ul role="list" className="divide-y divide-kids-ink/10">
                  {moreReviews.map((r) => (
                    <ReviewItem key={r.id} r={r} />
                  ))}
                </ul>
              </DetailsRow>
            </ListGroup>
          )}
        </section>

        {product.related.length > 0 && (
          <Section title="You may also like" href={categoryHref} tone="kids">
            <Rail label="You may also like">
              {product.related.slice(0, 6).map((p) => (
                <RailItem key={p.id} width="sm">
                  <StoreProductCard product={p} />
                </RailItem>
              ))}
            </Rail>
          </Section>
        )}
      </div>

      <StickyActionBar tone="kids">
        <div className="min-w-0 shrink-0">
          <p className="text-[17px] font-bold tabular-nums">{formatINR(product.pricePaise)}</p>
          <p className="text-[13px] text-kids-ink/75">{product.stock.label}</p>
        </div>
        <div className="flex min-w-0 flex-1 justify-end">
          {soldOut ? (
            <StockAlertButton productId={product.id} name={product.name} subscribed={mine.stockAlert} />
          ) : (
            <AddToBagButton
              size="lg"
              item={{
                productId: product.id,
                slug: product.slug,
                name: product.name,
                image: product.images[0] ?? null,
                unitPricePaise: product.pricePaise,
                maxQty: product.stock.maxQty,
              }}
            />
          )}
        </div>
      </StickyActionBar>
    </>
  );
}
