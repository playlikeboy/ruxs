import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Baby, ChevronDown, Package, RotateCcw, Truck } from "lucide-react";
import { getMyStoreProductState, getStoreProduct, getPublicStoreSettings } from "@/features/store/queries";
import { StoreBagIconLink, StoreBar } from "@/features/store/components/store-bag-link";
import { ProductGallery } from "@/features/store/components/product-gallery";
import { AddToBagButton } from "@/features/store/components/add-to-bag-button";
import { StockPill, StoreProductCard } from "@/features/store/components/store-product-card";
import { StoreClosedNotice } from "@/features/store/components/store-filters";
import { StoreRatingLine, StoreStars } from "@/features/store/components/store-rating";
import { WishlistButton } from "@/features/store/components/wishlist-button";
import { StockAlertButton } from "@/features/store/components/stock-alert-button";
import { ReviewForm } from "@/features/store/components/review-form";
import { DetailScreen } from "@/components/app-ui/screen";
import { MediaHero } from "@/components/app-ui/media-hero";
import { FactList } from "@/components/app-ui/fact-list";
import { Section } from "@/components/app-ui/section";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { ListGroup } from "@/components/app-ui/list-row";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { StickyActionBar } from "@/components/app-ui/sticky-action-bar";
import { TONE } from "@/components/app-ui/tone";
import { cn } from "@/components/ui/cn";
import { formatINR } from "@/core/money";
import type { StoreReviewView } from "@/features/store/types";

const t = TONE.kids;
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
        <summary
          className={cn(
            "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-ui-body font-semibold transition-colors duration-150 [&::-webkit-details-marker]:hidden",
            t.ink,
            t.hover,
            t.focusInset
          )}
        >
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <ChevronDown className={cn("h-5 w-5 shrink-0 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none", t.chevron)} aria-hidden="true" />
        </summary>
        <div className={cn("px-4 pb-4 text-ui-body", t.muted)}>{children}</div>
      </details>
    </li>
  );
}

function ReviewItem({ r }: { r: StoreReviewView }) {
  return (
    <li className="px-4 py-3">
      <p className="flex items-center gap-2">
        <StoreStars value={r.rating} />
        <span className="sr-only">{r.rating} out of 5</span>
      </p>
      {r.title && <p className={cn("mt-1 text-ui-body font-semibold", t.ink)}>{r.title}</p>}
      {r.body && <p className={cn("mt-1 line-clamp-4 whitespace-pre-line break-words text-ui-body", t.ink)}>{r.body}</p>}
      <p className={cn("mt-1 text-ui-caption", t.muted)}>
        {r.authorName} · <time dateTime={r.createdAt.toISOString()}>{reviewDate.format(r.createdAt)}</time>
      </p>
    </li>
  );
}

/** One product: Detail (kids). Gallery hero, facts, about, reviews, related; "Add to bag · ₹N" pinned. */
export default async function StoreProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, settings] = await Promise.all([getStoreProduct(slug), getPublicStoreSettings()]);
  if (!product) notFound();
  const mine = await getMyStoreProductState(product.id);
  const soldOut = product.stock.maxQty <= 0;
  const { rating, reviews } = product;
  const hasReviews = rating.count > 0 && rating.average != null;
  const categoryHref = `/app/kids/shop/${product.category.id}`;
  // One pill: stock when it matters, otherwise "In stock".
  const pill = soldOut || product.stock.kind === "low" ? <StockPill stock={product.stock} /> : <Pill tone="good">{product.stock.label}</Pill>;
  const geofence = settings.serviceability === "geofence";
  const deliveryValue = geofence
    ? settings.deliveryFeePaise === 0
      ? `Free in ${settings.serviceCity}`
      : `${settings.serviceCity} only`
    : "Across India";
  const deliveryLine = geofence
    ? `Delivering in ${settings.serviceCity} for now. ${
        settings.deliveryFeePaise === 0
          ? "Free delivery."
          : settings.freeDeliveryAbovePaise != null
            ? `Delivery ${formatINR(settings.deliveryFeePaise)}, free above ${formatINR(settings.freeDeliveryAbovePaise)}.`
            : `Delivery ${formatINR(settings.deliveryFeePaise)}.`
      }`
    : "Shipped by RUXs across India. Delivery time and charge are shown in the Bag for your PIN code.";
  const firstReviews = reviews.slice(0, 3);
  const moreReviews = reviews.slice(3);
  const meta = [product.brand && `by ${product.brand}`, product.tagline].filter(Boolean).join(" · ");

  const facts = [
    { icon: Baby, label: "Ages", value: product.ageLabel.replace(/\s*yrs?$/i, " years") },
    ...(product.boxContents.length > 0 ? [{ icon: Package, label: "In the box", value: `${product.boxContents.length} ${product.boxContents.length === 1 ? "item" : "items"}` }] : []),
    { icon: Truck, label: "Delivery", value: deliveryValue },
    ...(settings.returnWindowDays > 0 ? [{ icon: RotateCcw, label: "Returns", value: `${settings.returnWindowDays} days` }] : []),
  ];

  return (
    <DetailScreen
      tone="kids"
      header={
        <StoreBar
          title={product.category.name}
          back={categoryHref}
          backLabel={`Back to ${product.category.name}`}
          titleIsHeading={false}
          action={
            <>
              <WishlistButton productId={product.id} name={product.name} wishlisted={mine.wishlisted} />
              <StoreBagIconLink />
            </>
          }
        />
      }
      hero={
        <MediaHero
          tone="kids"
          // DetailScreen asks for pt-0 but cn() does not merge, so ScreenBody's pt-4 wins; pull the bleed media up to the header.
          className="-mt-4"
          cover={<ProductGallery images={product.images} name={product.name} category={product.categoryId} />}
          pill={pill}
          title={product.name}
          meta={
            <>
              {meta && <p className="line-clamp-2">{meta}</p>}
              {hasReviews && (
                <a href="#reviews" className={cn("-my-2 inline-flex min-h-11 items-center rounded-full hover:underline underline-offset-4", t.focus)}>
                  <StoreRatingLine rating={rating} />
                </a>
              )}
            </>
          }
          price={
            <PriceTag
              paise={product.pricePaise}
              mrpPaise={product.mrpPaise}
              unit={product.discountPercent > 0 ? `${product.discountPercent}% off · incl. GST` : "incl. GST"}
              size="lg"
              tone="kids"
            />
          }
        />
      }
      action={
        <StickyActionBar tone="kids">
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
        </StickyActionBar>
      }
    >
      {!settings.isOpen && <StoreClosedNotice message={settings.closedMessage} />}

      <FactList tone="kids" items={facts} />

      <Section title="About this product" tone="kids">
        {product.description && <p className={cn("whitespace-pre-line text-ui-body", t.ink)}>{product.description}</p>}
        <ListGroup label="Product details" tone="kids">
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
      </Section>

      <div id="reviews" className="scroll-mt-16">
        <Section
          title="Reviews"
          lead={hasReviews ? `${rating.average!.toFixed(1)} out of 5 · ${rating.count} ${rating.count === 1 ? "review" : "reviews"}` : undefined}
          tone="kids"
        >
          {!hasReviews && !mine.canReview && !mine.myReview && <p className={cn("text-ui-body", t.muted)}>No reviews yet. Families who buy it can review it after delivery.</p>}
          {!hasReviews && (mine.canReview || mine.myReview) && <p className={cn("text-ui-body", t.muted)}>No reviews yet. Be the first.</p>}
          {(mine.canReview || mine.myReview) && <ReviewForm productId={product.id} canReview={mine.canReview} myReview={mine.myReview} />}
          {firstReviews.length > 0 && (
            <ul role="list" className={cn("divide-y overflow-hidden border", t.radius, t.surface, t.border, t.divide)}>
              {firstReviews.map((r) => (
                <ReviewItem key={r.id} r={r} />
              ))}
            </ul>
          )}
          {moreReviews.length > 0 && (
            <ListGroup tone="kids">
              <DetailsRow title={`All ${reviews.length} reviews`}>
                <ul role="list" className={cn("-mx-4 divide-y", t.divide)}>
                  {moreReviews.map((r) => (
                    <ReviewItem key={r.id} r={r} />
                  ))}
                </ul>
              </DetailsRow>
            </ListGroup>
          )}
        </Section>
      </div>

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
    </DetailScreen>
  );
}
