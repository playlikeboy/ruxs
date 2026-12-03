import Link from "next/link";
import {LegalPage, SupportContacts} from "@/components/marketing/legal-page";
import { buildMetadata, SUPPORT_EMAIL, SUPPORT_WHATSAPP } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Contact RUXs",
  description:
    "How to reach RUXs about an order, a booking, the RUXs Store, your data or listing your business: email, WhatsApp messages and in-app support tickets.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <LegalPage
      title="Contact RUXs"
      path="/contact"
      updated="December 2026"
      intro={<p>Questions about an order, a booking, a bill, the RUXs Store or your data? Write to us and include your order or booking number if you have one.</p>}
    >
      <section className="space-y-2">
        <h2>Support</h2>
        <ul>
          <li>
            <strong>Email:</strong> <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </li>
          <li>
            <strong>WhatsApp:</strong>{" "}
            <a href={`https://wa.me/91${SUPPORT_WHATSAPP}`} target="_blank" rel="noopener noreferrer">
              {SUPPORT_WHATSAPP}<span className="sr-only"> (opens WhatsApp in a new tab)</span>
            </a>{" "}
            (messages only, no calls)
          </li>
          <li>
            <strong>In the app:</strong> signed-in households can raise a support ticket from <Link href="/app/tickets">Help and support</Link>.
          </li>
          <li>
            <strong>Support hours:</strong> Monday to Saturday, 10 am to 7 pm IST
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2>Orders from a local store or provider</h2>
        <p>
          Tiffin, water, milk, local stores, classes and other services are run by independent providers. For changes to a delivery or a class, use the order, plan or booking page in the app first. If something is still wrong, raise a ticket or{" "}
          <SupportContacts /> and we will help.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Businesses</h2>
        <p>
          To list your business, <Link href="/apply">apply here</Link>. Existing merchants can sign in to the <Link href="/merchant-panel">merchant workspace</Link>.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Grievance officer</h2>
        <p>
          For complaints about our service or about how we handle your personal data, write to the RUXs Grievance Officer at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with the subject &ldquo;Grievance&rdquo;. See also our <Link href="/privacy">privacy policy</Link>.
        </p>
      </section>

      <section className="space-y-2">
        <h2>Business details</h2>
        <ul>
          <li>
            <strong>Legal name:</strong> RUXs
          </li>
          <li>
            <strong>Registered address:</strong> Ranchi, Jharkhand, India
          </li>
        </ul>
      </section>
    </LegalPage>
  );
}
