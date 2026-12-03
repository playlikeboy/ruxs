import Link from "next/link";
import {LegalPage, SupportContacts} from "@/components/marketing/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Terms of Service",
  description:
    "Terms of service for RUXs: the marketplace for local services and kids' activity providers, the merchant tools, and orders from the RUXs Store.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      path="/terms"
      updated="December 2026"
      intro={
        <p>
          These terms apply when you use ruxs.in and the RUXs app, operated by RUXs, Ranchi, Jharkhand, India (&ldquo;RUXs&rdquo;, &ldquo;we&rdquo;). By using RUXs you agree to them.
        </p>
      }
    >
      <section className="space-y-2">
        <h2>1. What RUXs is</h2>
        <p>
          RUXs is a marketplace and a set of software tools for independent local businesses: tiffin kitchens, water suppliers, dairies, local stores, gift sellers, fitness trainers, physiotherapists, mehndi artists and kids&apos; class, workshop and learning-kit providers. Merchants use RUXs to manage their listings, orders, bookings, subscriptions, delivery run sheets and customer accounts.
        </p>
        <p>
          RUXs is not a caterer, water supplier, clinic, trainer or class provider. Each independent provider is solely responsible for the service they provide, including meal preparation, water quality, hygiene, delivery, instruction, and the supervision and safety of children in their care.
        </p>
        <p>
          The <strong>RUXs Store</strong> is the one exception: RUXs itself sells the kids&apos; kits and supplies listed there, sets their prices and is responsible for those orders. It ships across India; see the <Link href="/shipping-policy">shipping policy</Link>.
        </p>
      </section>

      <section className="space-y-2">
        <h2>2. Your account</h2>
        <ul>
          <li>You must be 18 or older to create an account. Parents and guardians book for their children from their own account.</li>
          <li>Give accurate details, especially your address and phone number, and keep your sign-in secure. You are responsible for activity on your account.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>3. Prices, bills and payments</h2>
        <ul>
          <li>Each provider sets its own prices, service area, schedule, cutoff times and terms, shown before you order, subscribe or book. RUXs Store prices are set by RUXs.</li>
          <li>Pay-on-delivery and monthly-bill payments are made directly to the provider, and RUXs takes no commission on them.</li>
          <li>Online payments are processed by Razorpay. Where a provider accepts online payments, RUXs keeps a fee from the provider&apos;s share; it is shown at checkout and you do not pay extra.</li>
          <li>Monthly bills are worked out from recorded deliveries. Billing records are never edited after the fact; any correction is added as a new, visible entry.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>4. Cancellations, returns and refunds</h2>
        <p>
          Cancellations, returns and refunds follow our <Link href="/refund-policy">refund and cancellation policy</Link>. Questions about a provider&apos;s service are first settled between you and the provider; you can raise a support ticket in the app and we will help.
        </p>
      </section>

      <section className="space-y-2">
        <h2>5. Merchants and providers</h2>
        <ul>
          <li>Merchants must hold any licences and registrations their business needs, describe their offer honestly and deliver what they sell.</li>
          <li>Kids&apos; activity providers must pass RUXs review before they can take bookings.</li>
          <li>Merchants may use customer details only to serve the orders and bookings made through RUXs.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>6. Acceptable use</h2>
        <p>
          Do not misuse RUXs: no fraud, false orders or claims, harassment, spam, or attempts to break or overload the service. We may suspend or close an account, merchant or listing that breaks these terms.
        </p>
      </section>

      <section className="space-y-2">
        <h2>7. Liability</h2>
        <p>
          We work to keep RUXs available and accurate, but the service is provided as it is. To the extent the law allows, RUXs is not liable for a provider&apos;s service, or for indirect or consequential losses. Nothing in these terms limits rights you have under the Consumer Protection Act, 2019 or other Indian law.
        </p>
      </section>

      <section className="space-y-2">
        <h2>8. Governing law</h2>
        <p>
          These terms are governed by the laws of India. Disputes are subject to the courts at Ranchi, Jharkhand.
        </p>
      </section>

      <section className="space-y-2">
        <h2>9. Changes and contact</h2>
        <p>
          We may update these terms; the date at the top shows the latest version. For questions about these terms, <SupportContacts />. See also our <Link href="/privacy">privacy policy</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
