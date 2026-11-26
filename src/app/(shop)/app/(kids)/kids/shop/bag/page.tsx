import type { Metadata } from "next";
import { getMyStoreCheckoutPrefill } from "@/features/store/queries";
import { StoreBar } from "@/features/store/components/store-bag-link";
import { BagCheckout } from "@/features/store/components/bag-checkout";
import { razorpayKeyId } from "@/lib/razorpay";

export const metadata: Metadata = { title: "Bag · RUXs Store" };

export default async function StoreBagPage() {
  // Last store order first, else the saved RUXs profile; the device's last-used address wins in the browser.
  const prefill = await getMyStoreCheckoutPrefill();

  return (
    <>
      <StoreBar title="Bag" back="/app/kids/shop" backLabel="Back to the store" />
      <div className="pt-4">
        <BagCheckout prefill={prefill} onlineEnabled={!!razorpayKeyId()} />
      </div>
    </>
  );
}
