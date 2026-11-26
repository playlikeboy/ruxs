import { notFound } from "next/navigation";
import { PriceTag } from "@/components/app-ui/price-tag";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { addDaysIST, todayIST } from "@/core/time";
import { getMyProfile, getSubscribableProduct } from "@/features/consumer/queries";
import { StoreCover } from "@/features/consumer/components/store-cover";
import { SubscribeForm } from "@/features/consumer/components/subscribe-form";
import { getCategoryMap } from "@/features/platform/queries";

export const metadata = { title: "Subscribe" };

export default async function SubscribePage({ params }: { params: Promise<{ slug: string; productId: string }> }) {
  const { slug, productId } = await params;
  const [{ profile }, row, category] = await Promise.all([getMyProfile(), getSubscribableProduct(productId), getCategoryMap()]);
  if (!row || row.vendor.slug !== slug) notFound();
  const { product, vendor } = row;

  return (
    <div className="pb-40">
      <ScreenHeader title="Start a plan" back={`/app/store/${slug}`} backLabel={`Back to ${vendor.name}`} />
      <div className="space-y-6 px-4 pt-4">
        <div className="flex items-center gap-4">
          <StoreCover cover={category(product.kind)} alt="" className="h-16 w-16 shrink-0 rounded-control" />
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-snug text-ink">{product.name}</h2>
            <p className="truncate text-[13px] text-muted">{vendor.name}</p>
            <PriceTag paise={product.pricePaise} unit={`per delivery · ${product.shift}`} className="mt-0.5" />
          </div>
        </div>
        <p className="text-[13px] text-muted tabular-nums">Change or skip a day until {product.cutoffAt} on that day.</p>
        <SubscribeForm
          productId={product.id}
          pricePaise={product.pricePaise}
          depositPaise={product.depositPaise}
          assetName={product.assetName}
          minStart={addDaysIST(todayIST(), 1)}
          hasAddress={!!profile}
          unit={product.assetName ?? (product.kind === "tiffin" ? "tiffin" : "unit")}
        />
      </div>
    </div>
  );
}
