import { ChevronDown, Ticket } from "lucide-react";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Section } from "@/components/app-ui/section";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { AppEmptyState } from "@/components/app-ui/empty-state";

const validFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

interface AvailablePass {
  id: string;
  name: string;
  description: string | null;
  creditsTotal: number;
  pricePaise: number;
  validityDays: number;
  terms: string | null;
}

interface PurchasedPass {
  purchase: {
    id: string;
    purchasedCredits: number;
    remainingCredits: number;
    validUntil: Date;
    paymentStatus: string;
    createdAt: Date;
  };
  pass: {
    name: string;
    description: string | null;
  };
}

/** Your active passes (sessions left), then passes on offer, then used or expired ones. */
export function PassesManager({ availablePasses, purchasedPasses }: { availablePasses: AvailablePass[]; purchasedPasses: PurchasedPass[]; isLoggedIn: boolean }) {
  const now = new Date();
  const rows = purchasedPasses.map((p) => {
    const expires = new Date(p.purchase.validUntil);
    const expired = expires < now;
    return { ...p, expires, expired, usable: !expired && p.purchase.remainingCredits > 0 };
  });
  const active = rows.filter((r) => r.usable);
  const past = rows.filter((r) => !r.usable);

  return (
    <>
      {active.length > 0 && (
        <Section title="Your passes" tone="kids">
          <ListGroup tone="kids" label="Your passes">
            {active.map(({ purchase, pass, expires }) => (
              <ListRow
                key={purchase.id}
                tone="kids"
                icon={Ticket}
                title={pass.name}
                status={
                  <Pill tone="good">
                    <span className="tabular-nums">{`${purchase.remainingCredits} ${purchase.remainingCredits === 1 ? "session" : "sessions"} left`}</span>
                  </Pill>
                }
                sub={`Until ${validFmt.format(expires)}`}
                href="/app/kids/workshops"
              />
            ))}
          </ListGroup>
        </Section>
      )}

      <Section title="Passes on offer" tone="kids" href="/app/kids/activities" linkLabel="Book a class">
        {availablePasses.length === 0 ? (
          <AppEmptyState tone="kids" framed size="compact" icon={Ticket} title="No passes right now" body="Holiday and weekend passes appear here when teachers add them." />
        ) : (
          <ul role="list" className="space-y-3">
            {availablePasses.map((pass) => (
              <li key={pass.id} className="rounded-ui-kids border border-kids-line bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-kids text-ui-body font-semibold text-kids-ink">{pass.name}</h3>
                    <p className="text-ui-caption tabular-nums text-kids-muted">
                      {pass.creditsTotal} {pass.creditsTotal === 1 ? "session" : "sessions"} · valid {pass.validityDays} days
                    </p>
                  </div>
                  <PriceTag paise={pass.pricePaise} size="md" tone="kids" className="shrink-0" />
                </div>
                {pass.description && <p className="mt-2 line-clamp-2 text-ui-body text-kids-muted">{pass.description}</p>}
                {pass.terms && (
                  <details className="group mt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-ui-control text-ui-body font-semibold text-kids-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                      Terms
                      <ChevronDown className="h-4 w-4 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                    </summary>
                    <p className="pb-1 text-ui-body text-kids-muted">{pass.terms}</p>
                  </details>
                )}
                <p className="mt-3 flex flex-wrap items-center gap-2 border-t border-kids-line pt-3 text-ui-caption text-kids-muted">
                  <Pill tone="neutral">Coming soon</Pill>
                  <span>Book single sessions for now.</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {past.length > 0 && (
        <Section title="Used or expired" tone="kids">
          <ListGroup tone="kids" label="Used or expired passes">
            {past.map(({ purchase, pass, expires, expired }) => (
              <ListRow
                key={purchase.id}
                tone="kids"
                icon={Ticket}
                title={pass.name}
                status={<Pill tone="neutral">{expired ? "Expired" : "Used up"}</Pill>}
                sub={`${expired ? "Ended" : "Until"} ${validFmt.format(expires)}`}
              />
            ))}
          </ListGroup>
        </Section>
      )}
    </>
  );
}
