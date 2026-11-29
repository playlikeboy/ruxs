"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, UserPlus } from "lucide-react";
import { formatINR } from "@/core/money";
import { enrollWorkshopAction } from "../actions";
import { Section } from "@/components/app-ui/section";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { ChoiceCard } from "@/components/app-ui/field";
import { Notice } from "@/components/app-ui/notice";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { ActionSummary, StickyActionBar } from "@/components/app-ui/sticky-action-bar";

interface ChildOption {
  id: string;
  displayName: string;
  schoolClass: string | null;
  birthYear: number | null;
}

/**
 * Reserve a workshop seat: pick the child, give guardian consent, then the one
 * primary action ("Reserve seat") in the StickyActionBar. The fee is paid at the
 * venue on the first day, never in the app.
 */
export function WorkshopEnrollForm({
  workshopId,
  pricePaise,
  capacity,
  enrolledCount: _enrolledCount,
  isFull,
  childProfiles,
}: {
  workshopId: string;
  pricePaise: number;
  capacity: number;
  enrolledCount: number;
  isFull: boolean;
  childProfiles: ChildOption[];
}) {
  const router = useRouter();
  const [selectedChildId, setSelectedChildId] = useState<string>(childProfiles[0]?.id || "");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  // One key per form so a retried submit is recognisable server-side.
  const [clientKey] = useState(() => `kwe-${crypto.randomUUID()}`);
  const noChild = childProfiles.length === 0;

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChildId) {
      setError("Add your child before reserving a seat.");
      return;
    }
    if (!consentAccepted) {
      setError("Tick the guardian consent box to reserve the seat.");
      return;
    }

    setError(null);
    setIsPending(true);

    try {
      const res = await enrollWorkshopAction({
        workshopId,
        childId: selectedChildId,
        clientKey,
        guardianConsent: consentAccepted,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setConfirmed(true);
      router.refresh();
    } catch {
      setError("Could not reserve the seat. Check your connection and try again.");
    } finally {
      setIsPending(false);
    }
  };

  if (confirmed) {
    return (
      <div role="status" ref={revealOnMount} className="scroll-mt-20">
        <AppEmptyState
          tone="kids"
          framed
          icon={CheckCircle2}
          title="Seat reserved"
          body={`Pay ${formatINR(pricePaise)} at the venue on the first day. The schedule is in Bookings.`}
          action={
            <AppButtonLink tone="kids" href="/app/kids/bookings">
              View my bookings
            </AppButtonLink>
          }
        />
      </div>
    );
  }

  if (isFull) {
    return (
      <Notice kind="warn" title="This workshop is full">
        All {capacity} seats are taken. Check the host for other dates.
      </Notice>
    );
  }

  return (
    <form onSubmit={handleEnroll} className="space-y-8" aria-label="Reserve a seat">
      {error && (
        <div ref={revealOnMount} className="scroll-mt-20">
          <Notice kind="bad" title="Couldn't reserve the seat">
            {error}
          </Notice>
        </div>
      )}

      <Section title="Who's going" tone="kids" href={noChild ? undefined : "/app/kids/children"} linkLabel="Manage">
        {noChild ? (
          <AppEmptyState
            tone="kids"
            framed
            size="compact"
            icon={UserPlus}
            title="Add your child first"
            body="We check the workshop fits their age."
            action={
              <AppButtonLink tone="kids" variant="secondary" href="/app/kids/children">
                Add a child
              </AppButtonLink>
            }
          />
        ) : (
          <div className="space-y-3">
            <fieldset className="space-y-2">
              <legend className="sr-only">Which child will attend</legend>
              {childProfiles.map((child) => (
                <ChoiceCard
                  key={child.id}
                  tone="kids"
                  name="childId"
                  value={child.id}
                  title={child.displayName}
                  sub={child.schoolClass ?? undefined}
                  checked={selectedChildId === child.id}
                  onChange={() => setSelectedChildId(child.id)}
                />
              ))}
            </fieldset>
            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-ui-kids border border-kids-line bg-white px-4 py-3 transition-colors duration-150 hover:border-kids-ink/30 has-[:checked]:border-kids-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kids-ink">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-kids-ink focus-visible:outline-none"
              />
              <span className="text-ui-body text-kids-ink">
                <span className="font-semibold">I&apos;m the parent or guardian</span>
                <span className="block text-ui-caption text-kids-muted">I agree to my child joining every session of this workshop.</span>
              </span>
            </label>
          </div>
        )}
      </Section>

      <StickyActionBar tone="kids">
        <ActionSummary tone="kids" caption="Pay at the venue" value={formatINR(pricePaise)} />
        <AppButton tone="kids" type="submit" pending={isPending} disabled={noChild}>
          {isPending ? "Reserving…" : "Reserve seat"}
        </AppButton>
      </StickyActionBar>
    </form>
  );
}

/** The submit button sits at the bottom; bring the result (success or error) into view when it appears. */
function revealOnMount(el: HTMLDivElement | null) {
  el?.scrollIntoView({ block: "start" });
}
