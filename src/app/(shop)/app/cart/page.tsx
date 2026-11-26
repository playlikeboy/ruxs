import { ShoppingBag } from "lucide-react";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { getMyProfile } from "@/features/consumer/queries";
import { Checkout } from "@/features/consumer/components/checkout";
import { razorpayKeyId } from "@/lib/razorpay";

export const metadata = { title: "Cart" };

export default async function CartPage() {
  const { profile } = await getMyProfile();
  const address = profile
    ? [profile.flat, profile.tower && `Tower ${profile.tower}`, profile.society, profile.area].filter(Boolean).join(", ")
    : null;

  return (
    <div className="min-h-dvh">
      <ScreenHeader size="large" title="Cart" />
      <div className="px-4 pb-4 pt-2">
        <ListGroup label="RUXs Store">
          <ListRow icon={ShoppingBag} title="RUXs Store bag" sub="Kits and toys from the Store" href="/app/kids/shop/bag" />
        </ListGroup>
      </div>
      <Checkout address={address} name={profile?.name ?? null} onlineEnabled={!!razorpayKeyId()} />
    </div>
  );
}
