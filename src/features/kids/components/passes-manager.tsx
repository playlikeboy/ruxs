"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Ticket } from "lucide-react";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Pill } from "@/components/app-ui/pill";
import { PriceTag } from "@/components/app-ui/price-tag";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { purchasePassAction } from "../actions";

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

export function PassesManager({
  availablePasses,
  purchasedPasses,
  isLoggedIn,
}: {
  availablePasses: AvailablePass[];
  purchasedPasses: PurchasedPass[];
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handlePurchase = async (passId: string) => {
    if (!isLoggedIn) {
      router.push(`/sign-in?next=/app/kids/passes`);
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setPurchasingId(passId);

    try {
      const res = await purchasePassAction({ passId });

      setPurchasingId(null);
      if (!res.ok) {
        setError(res.error);
      } else {
        setSuccessMsg("Pass added. Your credits are ready to use.");
        router.refresh();
      }
    } catch {
      setPurchasingId(null);
      setError("Could not reach RUXs. Check your connection and try again.");
    }
  };

  const buyVariant = availablePasses.length > 1 ? "secondary" : "primary";

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="text-[15px] font-semibold text-bad">
          {error}
        </p>
      )}
      {successMsg && (
        <p role="status" className="text-[15px] font-semibold text-good">
          {successMsg}
        </p>
      )}

      {purchasedPasses.length > 0 && (
        <section aria-labelledby="passes-mine" className="space-y-3">
          <h2 id="passes-mine" className="font-kids text-[17px] font-semibold text-kids-ink">Your passes</h2>
          <ListGroup tone="kids" label="Your passes">
            {purchasedPasses.map(({ purchase, pass }) => {
              const expiresDate = new Date(purchase.validUntil);
              const isExpired = expiresDate < new Date();
              const usable = !isExpired && purchase.remainingCredits > 0;
              return (
                <ListRow
                  key={purchase.id}
                  tone="kids"
                  icon={Ticket}
                  title={pass.name}
                  sub={`${purchase.remainingCredits} credits left · ${isExpired ? "Expired" : "Valid until"} ${validFmt.format(expiresDate)}`}
                  href={usable ? "/app/kids/workshops" : undefined}
                  trailing={<Pill tone={isExpired ? "neutral" : "good"}>{isExpired ? "Expired" : "Active"}</Pill>}
                />
              );
            })}
          </ListGroup>
        </section>
      )}

      <section aria-labelledby="passes-available" className="space-y-3">
        <h2 id="passes-available" className="font-kids text-[17px] font-semibold text-kids-ink">Holiday and weekend passes</h2>
        {availablePasses.length === 0 ? (
          <AppEmptyState tone="kids" framed icon={Ticket} title="No passes right now" body="New passes appear here when providers add them." />
        ) : (
          <ul role="list" className="space-y-3">
            {availablePasses.map((pass) => (
              <li key={pass.id} className="rounded-[20px] border border-kids-ink/10 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-kids-ink">{pass.name}</h3>
                    <p className="text-[13px] tabular-nums text-kids-ink/75">
                      {pass.creditsTotal} {pass.creditsTotal === 1 ? "session" : "sessions"} · valid {pass.validityDays} days
                    </p>
                  </div>
                  <PriceTag paise={pass.pricePaise} size="md" tone="kids" className="shrink-0" />
                </div>
                {pass.description && <p className="mt-2 line-clamp-2 text-[15px] text-kids-ink/75">{pass.description}</p>}
                {pass.terms && (
                  <details className="group mt-2">
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-control text-[15px] font-semibold text-kids-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                      Terms
                      <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                    </summary>
                    <p className="pb-1 text-[15px] leading-relaxed text-kids-ink/75">{pass.terms}</p>
                  </details>
                )}
                <button
                  type="button"
                  disabled={purchasingId === pass.id}
                  onClick={() => handlePurchase(pass.id)}
                  className={actionClass("kids", buyVariant, "mt-3 w-full")}
                >
                  {purchasingId === pass.id ? "Checking…" : "Coming soon"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
