import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, LogIn, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { CoverArt } from "@/components/ui/cover-art";
import { getKidsWorkshopById, getMyChildren } from "@/features/kids/queries";
import { hexclave } from "@/lib/auth/hexclave";
import { WorkshopEnrollForm } from "@/features/kids/components/workshop-enroll-form";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { PriceTag } from "@/components/app-ui/price-tag";
import { Pill } from "@/components/app-ui/pill";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { formatAgeRange, formatClassesList } from "@/core/kids/age-eligibility";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await getKidsWorkshopById(id);
  if (!data) return { title: "Workshop not found" };
  return {
    title: `${data.workshop.title} · RUXs Kids`,
    description: data.workshop.description ?? `Reserve a seat for ${data.workshop.title} by ${data.vendor.name} on RUXs Kids.`,
  };
}

/** One disclosure row inside a kids ListGroup (native details, works without JS). */
function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold text-kids-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/40 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="px-4 pb-4 text-[15px] leading-relaxed text-kids-ink">{children}</div>
      </details>
    </li>
  );
}

export default async function KidsWorkshopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getKidsWorkshopById(id);
  if (!data) notFound();

  const user = await hexclave.getUser();
  const children = user ? await getMyChildren() : [];
  const classes = (data.workshop.eligibleClasses as string[] | null) ?? [];
  const ageText = formatAgeRange(data.workshop.minAge, data.workshop.maxAge) + (classes.length ? ` · ${formatClassesList(classes)}` : "");
  const { remainingSeats, isAlmostFull } = data.availability;

  const dates = data.workshop.startDate === data.workshop.endDate ? data.workshop.startDate : `${data.workshop.startDate} to ${data.workshop.endDate}`;
  const facts = [ageText, dates, data.workshop.venueOrMode].filter(Boolean).join(" · ");
  const sessionCount = data.sessions.length;

  return (
    <>
      <ScreenHeader tone="kids" bleed title="Workshop" back="/app/kids/workshops" backLabel="Back to Workshops" />

      <div className="space-y-8 pb-4">
        <section aria-labelledby="workshop-title">
          <div className="-mx-4">
            <CoverArt theme={`${data.category.id} ${data.category.name}`} label={data.category.name} className="h-36 w-full" />
          </div>
          <h2 id="workshop-title" className="mt-4 font-kids text-[22px] font-semibold leading-tight text-kids-ink">{data.workshop.title}</h2>
          <p className="mt-2">
            {data.availability.isFull ? (
              <Pill tone="bad">Full</Pill>
            ) : (
              <Pill tone={isAlmostFull ? "warn" : "good"}>
                <span className="tabular-nums">{remainingSeats}</span> of <span className="tabular-nums">{data.workshop.capacity}</span> seats left
              </Pill>
            )}
          </p>
          <p className="mt-2 text-[15px] tabular-nums text-kids-ink/75">{facts}</p>
          {data.workshop.description && <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-kids-ink/75">{data.workshop.description}</p>}
          <PriceTag paise={data.workshop.pricePaise} unit="per child" size="lg" tone="kids" className="mt-3" />
        </section>

        <ListGroup tone="kids" label="Workshop details">
          <ListRow tone="kids" icon={UsersRound} title={data.vendor.name} sub="Hosted by" href={`/app/kids/providers/${data.vendor.slug}`} />
          <Disclosure title={`Schedule (${sessionCount} ${sessionCount === 1 ? "session" : "sessions"})`}>
            {sessionCount === 0 ? (
              <p className="text-kids-ink/75">Session times will be shared before the first day.</p>
            ) : (
              <ol className="space-y-2">
                {data.sessions.map((sess, idx) => (
                  <li key={sess.id} className="flex gap-3 tabular-nums">
                    <span className="w-5 shrink-0 font-semibold">{idx + 1}.</span>
                    <span className="min-w-0 flex-1">
                      {sess.sessionDate} · {sess.startTime}–{sess.endTime}
                      {sess.venueOrMode ? <span className="block text-[13px] text-kids-ink/75">{sess.venueOrMode}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Disclosure>
          <Disclosure title="What's included">
            <p className="text-kids-ink/75">{data.workshop.materialsDescription || "Ask the host what to bring."}</p>
          </Disclosure>
          <Disclosure title="Cancellation">
            <p className="text-kids-ink/75">{data.workshop.cancellationPolicy}</p>
            {data.workshop.address ? <p className="mt-2 text-kids-ink/75">Venue: {data.workshop.address}</p> : null}
          </Disclosure>
        </ListGroup>

        {user ? (
          <WorkshopEnrollForm
            workshopId={data.workshop.id}
            pricePaise={data.workshop.pricePaise}
            capacity={data.workshop.capacity}
            enrolledCount={data.enrolledCount}
            isFull={data.availability.isFull}
            childProfiles={children}
          />
        ) : (
          <AppEmptyState
            tone="kids"
            framed
            icon={LogIn}
            title="Sign in to reserve a seat"
            body="Choose your child and hold their seat."
            action={
              <Link href={`/sign-in?next=/app/kids/workshops/${data.workshop.id}`} className={actionClass("kids")}>
                Sign in
              </Link>
            }
          />
        )}
      </div>
    </>
  );
}
