import Link from "next/link";
import {LegalPage, SupportContacts} from "@/components/marketing/legal-page";
import { buildMetadata, SUPPORT_EMAIL } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Privacy Policy & DPDP Act 2023 Notice",
  description:
    "Plain-English privacy policy and Digital Personal Data Protection Act 2023 notice for RUXs households, parents, merchants and RUXs Store customers: what we collect, why, who sees it, how long we keep it and your rights.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      path="/privacy"
      updated="December 2026"
      intro={
        <p>
          This policy explains how RUXs collects and uses personal data, and the rights you have under India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act). RUXs is operated by RUXs, Ranchi, Jharkhand, India, which is the Data Fiduciary for the personal data described here.
        </p>
      }
    >
      <section className="space-y-2">
        <h2>1. Our promise</h2>
        <p>
          RUXs connects households and parents with local services, kids&apos; activity providers and the RUXs Store, our own shop for kids&apos; kits. We do not sell your data, we do not use advertising trackers, and we do not share phone numbers with marketers.
        </p>
      </section>

      <section className="space-y-2">
        <h2>2. What we collect</h2>
        <ul>
          <li><strong>Account:</strong> your name, email address or phone number used to sign in. Sign-in is handled by our authentication provider, Hexclave; RUXs never stores plain-text passwords.</li>
          <li><strong>Delivery details:</strong> your address (for example society, tower, floor and flat), phone number and, if you allow it, your location, used to show providers near you.</li>
          <li><strong>Orders, plans and bookings:</strong> what you order, subscribe to or book, delivery confirmations, day changes such as skips, returnable containers, bills and payment status.</li>
          <li><strong>Kids&apos; profiles:</strong> only what a parent or guardian enters: the child&apos;s name and, optionally, birth date or year, school class and notes such as allergies or interests, plus the safety consents the parent gives.</li>
          <li><strong>Payments:</strong> for online payments, the payment reference, amount and status from Razorpay. We never see or store your card number, UPI PIN or net-banking password.</li>
          <li><strong>Support:</strong> messages and tickets you send us.</li>
          <li><strong>Merchants and applicants:</strong> business name, owner name, phone, email, area and city, UPI ID and the catalogue, customer and billing records the merchant keeps on RUXs.</li>
          <li><strong>Technical data:</strong> basic logs (such as IP address, browser and pages requested) kept by our hosting provider for security and to keep the service running, and push-notification settings if you turn notifications on.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>3. Why we use it</h2>
        <ul>
          <li>To show you nearby providers and run the orders, plans, bookings and RUXs Store purchases you ask for.</li>
          <li>To work out bills, take payments and process refunds.</li>
          <li>To send updates about your orders and bookings, and to answer support requests.</li>
          <li>To review merchants and kids&apos; providers before they can take orders or bookings.</li>
          <li>To keep RUXs secure, prevent fraud and meet legal, tax and accounting duties.</li>
        </ul>
        <p>We use your data on the basis of the consent you give when you sign up, order or book, and for the legitimate uses the DPDP Act allows, such as meeting a legal obligation.</p>
      </section>

      <section className="space-y-2">
        <h2>4. Who sees it</h2>
        <ul>
          <li><strong>The provider you order from or book with</strong> sees what they need to serve you: your name, delivery address, phone number and order details, or your child&apos;s details for a booking. Providers&apos; own phone numbers are not shown to households.</li>
          <li><strong>Service providers working for us</strong>, only for the purposes above: hosting and security (Cloudflare), sign-in (Hexclave), payments (Razorpay), email and messaging, and getting RUXs Store orders to you.</li>
          <li><strong>Authorities</strong>, when the law requires it.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>5. Children&apos;s data</h2>
        <p>
          RUXs accounts are for adults. Children do not sign up themselves: a parent or lawful guardian adds a child&apos;s profile from their own account, and by doing so gives consent on the child&apos;s behalf. We use children&apos;s data only to show suitable activities and run the bookings the parent makes. We do not track children&apos;s behaviour, build profiles of them for advertising, or show them targeted ads. A parent can edit or remove a child&apos;s profile, or ask us to delete it, at any time.
        </p>
      </section>

      <section className="space-y-2">
        <h2>6. How long we keep it</h2>
        <ul>
          <li>Account, address and kids&apos; profile data are kept while your account is active, and deleted within 30 days after you ask us to delete your account.</li>
          <li>Records of orders, payments, bills and refunds are kept for as long as Indian tax and accounting law requires, even after an account is closed. Billing records are never edited after the fact; corrections are added as new entries.</li>
          <li>Merchant applications that do not go ahead are deleted within 30 days.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>7. Your rights</h2>
        <p>Under the DPDP Act you can:</p>
        <ul>
          <li>ask for a summary of the personal data we hold about you and who we shared it with;</li>
          <li>ask us to correct, complete or update it;</li>
          <li>ask us to erase it, subject to the records we must keep by law;</li>
          <li>withdraw your consent at any time (this stops future use, and some services may then no longer work);</li>
          <li>nominate someone to exercise these rights if you die or become unable to; and</li>
          <li>raise a grievance with us, and then with the Data Protection Board of India if you are not satisfied with our answer.</li>
        </ul>
        <p>
          To use any of these rights, <SupportContacts />. We reply within 30 days.
        </p>
      </section>

      <section className="space-y-2">
        <h2>8. Security</h2>
        <p>
          RUXs is served only over HTTPS. Household self-service links are long random tokens that only the household and its provider have, and we store them in hashed form. Access to admin tools is limited to people who need it.
        </p>
      </section>

      <section className="space-y-2">
        <h2>9. Cookies</h2>
        <p>We use only the cookies needed to sign you in and keep RUXs working. We do not use advertising cookies.</p>
      </section>

      <section className="space-y-2">
        <h2>10. Grievance officer</h2>
        <p>
          Grievance Officer, RUXs, Ranchi, Jharkhand, India. Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the subject &ldquo;Privacy grievance&rdquo;.
        </p>
      </section>

      <section className="space-y-2">
        <h2>11. Changes</h2>
        <p>
          If we change this policy, we update it on this page and change the date at the top. See also our <Link href="/terms">terms</Link> and <Link href="/contact">contact page</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
