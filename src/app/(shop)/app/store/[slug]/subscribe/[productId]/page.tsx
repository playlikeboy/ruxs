import { MapPin } from "lucide-react";
import { notFound } from "next/navigation";
import { CoverArt } from "@/components/ui/cover-art";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Notice } from "@/components/app-ui/notice";
import { PriceTag } from "@/components/app-ui/price-tag";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CheckoutScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { Thumb } from "@/components/app-ui/thumb";
import { addDaysIST, todayIST } from "@/core/time";
import { getMyProfile, getSubscribableProduct } from "@/features/consumer/queries";
import { SubscribeForm } from "@/features/consumer/components/subscribe-form";
import { clockLabel } from "@/lib/clock";

export const metadata = { title: "Start a plan" };

export default async function SubscribePage({ params }: { params: Promise<{ slug: string; productId: string }> }) {
  const { slug, productId } = await params;
  const [{ profile }, row] = await Promise.all([getMyProfile(), getSubscribableProduct(productId)]);
  if (!row || row.vendor.slug !== slug) notFound();
  const { product, vendor } = row;
  const next = encodeURIComponent(`/app/store/${slug}/subscribe/${productId}`);

  return (
    <CheckoutScreen
      header={<ScreenHeader title="Start a plan" subtitle={vendor.name} back={`/app/store/${slug}`} backLabel={`Back to ${vendor.name}`} />}
      notice={
        <Notice kind="info" title={`Change or skip by ${clockLabel(product.cutoffAt)}`}>
          Skip or change any day from Plans until {clockLabel(product.cutoffAt)} on that day.
        </Notice>
      }
      // SubscribeForm pins its own StickyActionBar (it needs the form state); this reserves the space for it.
      action={<></>}
    >
      <Section title="Your plan">
        <div className="flex items-center gap-3 rounded-ui-card border border-line bg-surface p-3">
          <Thumb size="lg" cover={<CoverArt theme={product.kind} />} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-ui-body font-semibold text-ink">{product.name}</p>
            <p className="truncate text-ui-caption text-muted">
              {[vendor.name, product.shift ? product.shift.charAt(0).toUpperCase() + product.shift.slice(1) : null].filter(Boolean).join(" · ")}
            </p>
            <PriceTag paise={product.pricePaise} unit="per delivery" className="mt-1" />
          </div>
        </div>
      </Section>
      <SubscribeForm
        productId={product.id}
        pricePaise={product.pricePaise}
        depositPaise={product.depositPaise}
        assetName={product.assetName}
        minStart={addDaysIST(todayIST(), 1)}
        hasAddress={!!profile}
        unit={product.assetName ?? (product.kind === "tiffin" ? "tiffin" : "unit")}
        where={
          <Section title="Deliver to">
            <ListGroup label="Delivery address">
              <ListRow
                icon={MapPin}
                title={profile ? `${profile.flat}, ${profile.society}` : "Add your address"}
                sub={profile ? profile.area : "Needed before the first delivery"}
                href={`/app/account?next=${next}`}
                trailing={<span className="text-ui-body font-semibold text-accent">{profile ? "Change" : "Add"}</span>}
              />
            </ListGroup>
          </Section>
        }
      />
    </CheckoutScreen>
  );
}
