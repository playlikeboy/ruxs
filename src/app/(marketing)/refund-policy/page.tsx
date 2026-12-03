import Link from "next/link";
import {LegalPage, SupportContacts} from "@/components/marketing/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Refund & Cancellation Policy",
  description:
    "How cancellations, returns and refunds work on RUXs: RUXs Store orders, orders from local stores, daily subscriptions and kids' class bookings.",
  path: "/refund-policy",
});

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      path="/refund-policy"
      updated="December 2026"
      intro={
        <p>
          RUXs has two kinds of seller. The <strong>RUXs Store</strong> is our own shop, so RUXs handles its cancellations, returns and refunds. Everything else (tiffin, water, milk, local stores, kids&apos; classes and other services) is sold by independent providers who set their own terms, shown before you order or book.
        </p>
      }
    >
      <section className="space-y-2">
        <h2>1. RUXs Store orders</h2>
        <ul>
          <li>
            <strong>Cancelling:</strong> you can cancel from your order page until the order is packed. After that it is on its way and can be returned instead.
          </li>
          <li>
            <strong>If we cancel:</strong> we may cancel an order before dispatch, for example if an item is out of stock or we cannot deliver to your PIN code. We tell you and refund anything you paid.
          </li>
          <li>
            <strong>Returns:</strong> ask for a return from your order page within the return window shown on the order, counted from the day it is delivered (currently 7 days). Returns cover the whole order. We review each request and tell you if it is approved.
          </li>
          <li>
            <strong>Return shipping:</strong> free when an item arrives damaged, faulty or wrong, and we arrange the pickup. For other returns we tell you the return shipping cost before you confirm.
          </li>
          <li>
            <strong>Damaged, wrong or missing items:</strong> contact us with your order number and photos as soon as you open the parcel, and we will put it right with a replacement or a refund.
          </li>
          <li>
            <strong>Not returnable:</strong> opened consumables such as paints, clay, slime and science-kit chemicals, unless they arrived faulty.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>2. Orders from local stores and providers</h2>
        <ul>
          <li>
            <strong>Cancelling:</strong> you can cancel an order from the app until the store accepts it. After that, ask the store through the order page or raise a support ticket.
          </li>
          <li>
            <strong>Paid online:</strong> if an order you paid online is cancelled or cannot be delivered, RUXs refunds the payment to you.
          </li>
          <li>
            <strong>Paid on delivery or on your monthly bill:</strong> you pay the provider directly, so the provider settles any refund or correction with you. If you cannot agree, raise a support ticket and we will help.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>3. Daily subscriptions (tiffin, water, milk)</h2>
        <ul>
          <li>Skip a day in the app before the provider&apos;s cutoff time and you are not charged for it.</li>
          <li>A change made after the cutoff may still be charged, because the provider has already prepared or loaded your order. The app shows the cutoff before you change anything.</li>
          <li>You can stop a plan from the app. Monthly bills are worked out from what was delivered, so a stopped plan is not charged for later days.</li>
          <li>Any advance or deposit (for example for water cans) is returned on the terms the provider showed when you subscribed.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>4. Kids&apos; classes and workshops</h2>
        <ul>
          <li>Cancel a booking from Bookings in the app before the provider&apos;s cancellation cutoff shown on the booking.</li>
          <li>If you chose to pay at the session, there is nothing to refund. If you paid online, RUXs refunds you when you cancel before the cutoff or when the provider cancels the session.</li>
          <li>Passes and multi-session packages follow the provider&apos;s terms shown before you buy.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>5. How refunds are paid</h2>
        <ul>
          <li>
            <strong>Online payments</strong> (UPI, cards, net banking through Razorpay) are refunded to the same account or card. Once we start the refund, banks usually take 5 to 7 working days to show it.
          </li>
          <li>
            <strong>Cash on delivery</strong> orders are refunded by UPI or bank transfer to the account you share with us by email or WhatsApp.
          </li>
          <li>
            We start an approved refund within 5 working days.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>6. Help</h2>
        <p>
          For a cancellation, return or refund question, raise a ticket in the app or <SupportContacts />. See also our <Link href="/shipping-policy">shipping policy</Link> and <Link href="/terms">terms</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
