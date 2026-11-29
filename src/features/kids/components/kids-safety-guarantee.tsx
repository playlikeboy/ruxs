import { CalendarCheck, ChevronDown, CircleCheck, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";

const POINTS: { icon: LucideIcon; title: string; description: string }[] = [
  { icon: ShieldCheck, title: "Reviewed providers", description: "RUXs reviews every kids provider before they can take bookings." },
  { icon: CircleCheck, title: "Confirmed by the teacher", description: "You request a time; the teacher confirms it." },
  { icon: Wallet, title: "Pay at the session", description: "No advance payment. Pay the provider at the class." },
  { icon: CalendarCheck, title: "Cancel before it starts", description: "Withdraw a request or cancel from Bookings before it begins." },
];

/**
 * What RUXs does for families, as one disclosure row. Render it inside a
 * kids-tone ListGroup (it is an <li>). Native <details>, so it works without JS.
 */
export function KidsSafetyGuarantee() {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-kids-cream focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-kids-sunken text-kids-ink" aria-hidden="true">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <span className="min-w-0 flex-1 truncate text-ui-body font-semibold text-kids-ink">How RUXs keeps kids safe</span>
          <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/45 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <ul role="list" className="space-y-3 px-4 pb-4">
          {POINTS.map(({ icon: Icon, title, description }) => (
            <li key={title} className="flex gap-3">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-kids-muted" aria-hidden="true" />
              <p className="text-ui-body text-kids-ink">
                <span className="font-semibold">{title}.</span> <span className="text-kids-muted">{description}</span>
              </p>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
