import { CheckoutScreen } from "@/components/app-ui/screen";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { getMyProfile } from "@/features/consumer/queries";
import { getMyStoreCheckoutPrefill } from "@/features/store/queries";
import { Bag } from "@/features/consumer/components/checkout";
import { razorpayKeyId } from "@/lib/razorpay";

export const metadata = { title: "Bag" };

/**
 * The one Bag: Checkout template with a large header. The local-store cart and
 * the RUXs Store bag each check out on their own (features/consumer/components/checkout.tsx).
 */
export default async function BagPage() {
  // Store prefill: last store order first, else the saved RUXs profile; the device's last-used address wins in the browser.
  const [{ profile }, storePrefill] = await Promise.all([getMyProfile(), getMyStoreCheckoutPrefill()]);
  const address = profile
    ? [profile.flat, profile.tower && `Tower ${profile.tower}`, profile.society, profile.area].filter(Boolean).join(", ")
    : null;

  return (
    <CheckoutScreen header={<ScreenHeader size="large" title="Bag" />}>
      <Bag address={address} name={profile?.name ?? null} onlineEnabled={!!razorpayKeyId()} storePrefill={storePrefill} />
    </CheckoutScreen>
  );
}
