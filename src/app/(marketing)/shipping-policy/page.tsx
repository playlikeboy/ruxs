import Link from "next/link";
import {LegalPage, SupportContacts} from "@/components/marketing/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Shipping & Delivery Policy",
  description:
    "How RUXs Store orders ship across India: serviceable PIN codes, delivery fees and estimates shown at checkout, order tracking, and how local providers deliver in their own area.",
  path: "/shipping-policy",
});

export default function ShippingPolicyPage() {
  return (
    <LegalPage
      title="Shipping & Delivery Policy"
      path="/shipping-policy"
      updated="December 2026"
      intro={
        <p>
          This policy covers the <strong>RUXs Store</strong>, the kids&apos; kits and supplies that RUXs sells and ships itself. Local providers on RUXs deliver in their own service area on their own schedule, described at the end.
        </p>
      }
    >
      <section className="space-y-2">
        <h2>1. Where we ship</h2>
        <p>
          The RUXs Store ships across India. Enter your 6-digit PIN code at checkout to see whether we deliver there. If we cannot deliver to a PIN code, checkout tells you before you pay.
        </p>
      </section>

      <section className="space-y-2">
        <h2>2. Delivery charges</h2>
        <p>
          The delivery fee for your order, and any order value above which delivery is free, are shown in your bag at checkout before you pay.
        </p>
      </section>

      <section className="space-y-2">
        <h2>3. When your order arrives</h2>
        <ul>
          <li>
            <strong>Dispatch:</strong> we pack and dispatch orders within 2 working days of placing them.
          </li>
          <li>
            <strong>Delivery estimate:</strong> checkout shows an estimated delivery time for your PIN code, counted from dispatch. It is an estimate, not a guarantee, and remote areas can take longer.
          </li>
          <li>
            <strong>Tracking:</strong> your order page shows each step: placed, packed, out for delivery and delivered.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>4. Paying</h2>
        <p>
          Pay online by UPI, card or net banking through Razorpay. Cash on delivery is available for some PIN codes and order values; checkout shows whether you can use it.
        </p>
      </section>

      <section className="space-y-2">
        <h2>5. Address and delivery problems</h2>
        <ul>
          <li>Check your name, address, PIN code and phone number before you place the order. If something is wrong, contact us before the order is packed.</li>
          <li>If a parcel arrives damaged or is not delivered by the estimated date, contact us with your order number and we will sort it out.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>6. Local providers</h2>
        <p>
          Tiffin kitchens, water suppliers, dairies, local stores and other providers deliver within their own service area, on the days and times they show in the app. They set their own delivery fee, if any. Kids&apos; classes take place at the venue, home or online option the provider lists.
        </p>
      </section>

      <section className="space-y-2">
        <h2>7. Help</h2>
        <p>
          For a delivery question, <SupportContacts />. Cancellations and returns are covered in our <Link href="/refund-policy">refund and cancellation policy</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
