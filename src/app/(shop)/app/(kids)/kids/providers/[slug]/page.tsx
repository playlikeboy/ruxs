import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronDown, ExternalLink, FileBadge, GraduationCap, ImageIcon, ShieldCheck, Star } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { getKidsProviderBySlug } from "@/features/kids/queries";
import { formatINR } from "@/core/money";
import { formatAgeRange } from "@/core/kids/age-eligibility";
import { getYouTubeEmbedUrl } from "@/core/media";
import { safeHttpUrl } from "@/core/html";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Pill } from "@/components/app-ui/pill";
import { AppEmptyState } from "@/components/app-ui/empty-state";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getKidsProviderBySlug(slug);
  if (!data) return { title: "Provider not found" };
  return {
    title: `${data.vendor.name} · RUXs Kids`,
    description: data.profile?.headline ?? `Kids classes and workshops by ${data.vendor.name} in ${data.vendor.area}.`,
  };
}

function FileLinks({ title, icon: Icon, urls, noun }: { title: string; icon: typeof FileBadge; urls: string[]; noun: string }) {
  const safe = urls.map((u) => safeHttpUrl(u)).filter((u): u is string => Boolean(u));
  if (safe.length === 0) return null;
  return (
    <div>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {safe.map((url, i) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-kids-ink/15 px-3.5 text-[15px] font-medium hover:border-kids-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink">
              <Icon className="h-4 w-4" aria-hidden="true" /> {noun} {i + 1}
              <ExternalLink className="h-3.5 w-3.5 text-kids-ink/60" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function KidsProviderProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getKidsProviderBySlug(slug);
  if (!data) notFound();

  const { vendor, profile, services, workshops, reviews } = data;
  const isVerified = profile?.verificationStatus === "approved";
  const lead = services[0]?.category ?? workshops[0]?.category;
  const embed = getYouTubeEmbedUrl(profile?.previewVideoUrl ?? undefined);

  const metaLine = [vendor.area, profile?.experienceYears ? `${profile.experienceYears} years teaching` : null].filter(Boolean).join(" · ");
  const avg = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
  const firstReviews = reviews.slice(0, 3);
  const moreReviews = reviews.slice(3);
  const hasAbout = Boolean(
    profile?.safetyNotes ||
      profile?.qualifications ||
      (profile?.specialties && profile.specialties.length > 0) ||
      (profile?.languages && profile.languages.length > 0) ||
      embed ||
      (profile?.certificates && profile.certificates.length > 0) ||
      (profile?.galleryImages && profile.galleryImages.length > 0)
  );

  return (
    <>
      <ScreenHeader tone="kids" bleed title={vendor.name} back="/app/kids/activities" backLabel="Back to Classes" />

      <div className="space-y-8 pb-4">
        <section aria-label="About">
          <div className="-mx-4">
            <CoverArt theme={lead ? `${lead.id} ${lead.name}` : "kids"} className="h-32 w-full" />
          </div>
          {isVerified && (
            <p className="mt-4">
              <Pill tone="good">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Reviewed by RUXs
              </Pill>
            </p>
          )}
          {metaLine && <p className="mt-2 text-[15px] tabular-nums text-kids-ink/75">{metaLine}</p>}
          {profile?.headline && <p className="mt-1 line-clamp-2 text-[15px] text-kids-ink">{profile.headline}</p>}
          {profile?.guardianSupervisionRequired && (
            <p className="mt-2 text-[15px] font-semibold text-warn">A parent or guardian stays home during home sessions.</p>
          )}
          {hasAbout && (
            <ListGroup tone="kids" label="Provider details" className="mt-4">
              <li>
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold text-kids-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate">About this provider</span>
                    <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/40 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <div className="space-y-4 px-4 pb-4 text-[15px] leading-relaxed text-kids-ink">
                    <dl className="space-y-3">
                      {profile?.safetyNotes && (
                        <div>
                          <dt className="font-semibold">RUXs review notes</dt>
                          <dd className="text-kids-ink/75">{profile.safetyNotes}</dd>
                        </div>
                      )}
                      {profile?.qualifications && (
                        <div>
                          <dt className="font-semibold">Qualifications (provider&apos;s own)</dt>
                          <dd className="text-kids-ink/75">{profile.qualifications}</dd>
                        </div>
                      )}
                      {profile?.specialties && profile.specialties.length > 0 && (
                        <div>
                          <dt className="font-semibold">Specialties</dt>
                          <dd className="text-kids-ink/75">{profile.specialties.join(", ")}</dd>
                        </div>
                      )}
                      {profile?.languages && profile.languages.length > 0 && (
                        <div>
                          <dt className="font-semibold">Languages</dt>
                          <dd className="text-kids-ink/75">{profile.languages.join(", ")}</dd>
                        </div>
                      )}
                    </dl>
                    {embed && (
                      <div className="aspect-video w-full overflow-hidden rounded-control bg-black">
                        <iframe src={embed} title={`${vendor.name} preview`} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" className="h-full w-full border-0" />
                      </div>
                    )}
                    <FileLinks title="Certificates" icon={FileBadge} urls={profile?.certificates ?? []} noun="Certificate" />
                    <FileLinks title="Studio photos" icon={ImageIcon} urls={profile?.galleryImages ?? []} noun="Photo" />
                  </div>
                </details>
              </li>
            </ListGroup>
          )}
        </section>

        <Section title="Classes" tone="kids">
          {services.length === 0 ? (
            <AppEmptyState tone="kids" framed icon={GraduationCap} title="No classes listed yet" />
          ) : (
            <ListGroup tone="kids" label="Classes">
              {services.map(({ service, category }) => (
                <ListRow
                  key={service.id}
                  tone="kids"
                  href={`/app/kids/services/${service.id}`}
                  media={<CoverArt theme={`${category.id} ${category.name}`} className="h-12 w-12" />}
                  title={service.title}
                  sub={`${category.name} · ${formatAgeRange(service.minAge, service.maxAge)}`}
                  trailing={<span className="text-[15px] font-semibold tabular-nums">{formatINR(service.pricePaise)}</span>}
                />
              ))}
            </ListGroup>
          )}
        </Section>

        {workshops.length > 0 && (
          <Section title="Workshops and camps" tone="kids">
            <ListGroup tone="kids" label="Workshops and camps">
              {workshops.map(({ workshop, category }) => (
                <ListRow
                  key={workshop.id}
                  tone="kids"
                  href={`/app/kids/workshops/${workshop.id}`}
                  media={<CoverArt theme="camp" className="h-12 w-12" />}
                  title={workshop.title}
                  sub={category.name}
                  trailing={<span className="text-[15px] font-semibold tabular-nums">{formatINR(workshop.pricePaise)}</span>}
                />
              ))}
            </ListGroup>
          </Section>
        )}

        <Section title="Parent reviews" tone="kids">
          {reviews.length === 0 ? (
            <p className="text-[15px] text-kids-ink/75">No reviews yet. Parents can review after a completed class.</p>
          ) : (
            <div className="space-y-3">
              <p className="flex items-center gap-1.5 text-[15px] text-kids-ink">
                <Star className="h-4 w-4 fill-kids-sunny text-warn" aria-hidden="true" />
                <span className="font-semibold tabular-nums">{avg.toFixed(1)}</span>
                <span className="text-kids-ink/75 tabular-nums">
                  ({reviews.length} {reviews.length === 1 ? "review" : "reviews"})
                </span>
              </p>
              <ReviewItems items={firstReviews} />
              {moreReviews.length > 0 && (
                <details className="group">
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-control text-[15px] font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
                    All {reviews.length} reviews
                    <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <ReviewItems items={moreReviews} className="mt-3" />
                </details>
              )}
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

const reviewDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

function ReviewItems({ items, className }: { items: { id: string; rating: number; reviewText: string | null; createdAt: Date | string }[]; className?: string }) {
  return (
    <ul role="list" className={`divide-y divide-kids-ink/10 overflow-hidden rounded-[20px] border border-kids-ink/10 bg-white ${className ?? ""}`}>
      {items.map((rev) => (
        <li key={rev.id} className="px-4 py-3">
          <p className="flex items-center justify-between gap-3 text-[13px] text-kids-ink/75">
            <span className="inline-flex items-center gap-1 font-semibold text-kids-ink tabular-nums">
              <Star className="h-3.5 w-3.5 fill-kids-sunny text-warn" aria-hidden="true" />
              {rev.rating}
              <span className="sr-only"> out of 5</span>
            </span>
            <span>{reviewDate.format(new Date(rev.createdAt))}</span>
          </p>
          {rev.reviewText && <p className="mt-1 text-[15px] text-kids-ink">{rev.reviewText}</p>}
        </li>
      ))}
    </ul>
  );
}
