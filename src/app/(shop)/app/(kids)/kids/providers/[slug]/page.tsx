import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Award, ChevronDown, ExternalLink, FileBadge, GraduationCap, ImageIcon, Languages, MapPin, ShieldCheck, Star, type LucideIcon } from "lucide-react";
import { CoverArt } from "@/components/ui/cover-art";
import { getKidsProviderBySlug } from "@/features/kids/queries";
import { formatAgeRange } from "@/core/kids/age-eligibility";
import { getYouTubeEmbedUrl } from "@/core/media";
import { safeHttpUrl } from "@/core/html";
import { formatDateRange } from "@/features/kids/components/booking-display";
import { KidsSafetyGuarantee } from "@/features/kids/components/kids-safety-guarantee";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { DetailScreen } from "@/components/app-ui/screen";
import { MediaHero } from "@/components/app-ui/media-hero";
import { FactList } from "@/components/app-ui/fact-list";
import { Section } from "@/components/app-ui/section";
import { ListGroup } from "@/components/app-ui/list-row";
import { MediaCard, CardList } from "@/components/app-ui/media-card";
import { Rail, RailItem } from "@/components/app-ui/rail";
import { Pill } from "@/components/app-ui/pill";
import { Notice } from "@/components/app-ui/notice";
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

function FileLinks({ title, icon: Icon, urls, noun }: { title: string; icon: LucideIcon; urls: string[]; noun: string }) {
  const safe = urls.map((u) => safeHttpUrl(u)).filter((u): u is string => Boolean(u));
  if (safe.length === 0) return null;
  return (
    <div>
      <h3 className="text-ui-body font-semibold text-kids-ink">{title}</h3>
      <ul role="list" className="mt-2 flex flex-wrap gap-2">
        {safe.map((url, i) => (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-kids-line bg-white px-4 text-ui-body font-semibold text-kids-ink transition-colors duration-150 hover:border-kids-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
            >
              <Icon className="h-4 w-4" aria-hidden="true" /> {noun} {i + 1}
              <ExternalLink className="h-4 w-4 text-kids-muted" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

const reviewDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

function ReviewItems({ items }: { items: { id: string; rating: number; reviewText: string | null; createdAt: Date | string }[] }) {
  return (
    <ListGroup tone="kids" label="Parent reviews">
      {items.map((rev) => (
        <li key={rev.id} className="px-4 py-3">
          <p className="flex items-center justify-between gap-3 text-ui-caption text-kids-muted">
            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-kids-ink">
              <Star className="h-4 w-4 fill-current text-warn" aria-hidden="true" />
              {rev.rating}
              <span className="sr-only"> out of 5</span>
            </span>
            <span>{reviewDate.format(new Date(rev.createdAt))}</span>
          </p>
          {rev.reviewText && <p className="mt-1 text-ui-body text-kids-ink">{rev.reviewText}</p>}
        </li>
      ))}
    </ListGroup>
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
  const avg = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;

  const facts: { icon: LucideIcon; label: string; value: string }[] = [
    vendor.area ? { icon: MapPin, label: "Area", value: vendor.area } : null,
    profile?.experienceYears ? { icon: Award, label: "Teaching", value: `${profile.experienceYears} years` } : null,
    profile?.languages && profile.languages.length > 0 ? { icon: Languages, label: "Languages", value: profile.languages.join(", ") } : null,
    { icon: Star, label: "Parent reviews", value: reviews.length > 0 ? `${avg.toFixed(1)} from ${reviews.length}` : "New" },
  ].filter((f): f is { icon: LucideIcon; label: string; value: string } => Boolean(f));

  const hasAbout = Boolean(
    profile?.safetyNotes ||
      profile?.qualifications ||
      (profile?.specialties && profile.specialties.length > 0) ||
      embed ||
      (profile?.certificates && profile.certificates.length > 0) ||
      (profile?.galleryImages && profile.galleryImages.length > 0)
  );

  return (
    <DetailScreen
      tone="kids"
      header={<ScreenHeader tone="kids" title="Teacher" titleAs="span" back="/app/kids/activities" backLabel="Back to Classes" />}
      hero={
        <MediaHero
          tone="kids"
          cover={<CoverArt theme={lead ? `${lead.id} ${lead.name}` : "kids"} />}
          pill={
            isVerified ? (
              <Pill tone="good" icon={ShieldCheck}>
                Reviewed by RUXs
              </Pill>
            ) : undefined
          }
          title={vendor.name}
          meta={profile?.headline ?? undefined}
        />
      }
    >
      <FactList tone="kids" items={facts} />

      {profile?.guardianSupervisionRequired && (
        <Notice kind="warn" title="A parent stays home">
          For home sessions, a parent or guardian must be at home for the whole class.
        </Notice>
      )}

      <Section title="Classes" tone="kids">
        {services.length === 0 ? (
          <AppEmptyState tone="kids" framed size="compact" icon={GraduationCap} title="No classes listed yet" body="Check their workshops, or come back soon." />
        ) : (
          <CardList label="Classes">
            {services.map(({ service, category }) => (
              <li key={service.id}>
                <MediaCard
                  tone="kids"
                  layout="row"
                  href={`/app/kids/services/${service.id}`}
                  title={service.title}
                  meta={`${formatAgeRange(service.minAge, service.maxAge)} · ${service.durationMinutes} min`}
                  cover={<CoverArt theme={`${category.id} ${category.name}`} />}
                  pricePaise={service.pricePaise}
                  priceUnit="per session"
                />
              </li>
            ))}
          </CardList>
        )}
      </Section>

      {workshops.length > 0 && (
        <Section title="Workshops and camps" tone="kids">
          <Rail label="Workshops and camps">
            {workshops.map(({ workshop, category }) => (
              <RailItem key={workshop.id} width="md">
                <MediaCard
                  tone="kids"
                  href={`/app/kids/workshops/${workshop.id}`}
                  title={workshop.title}
                  meta={`${formatDateRange(workshop.startDate, workshop.endDate)} · ${formatAgeRange(workshop.minAge, workshop.maxAge)}`}
                  cover={<CoverArt theme={`${category.id} ${category.name} camp`} />}
                  pricePaise={workshop.pricePaise}
                  priceUnit="per child"
                />
              </RailItem>
            ))}
          </Rail>
        </Section>
      )}

      {hasAbout && (
        <Section title="About" tone="kids">
          <details className="group rounded-ui-kids border border-kids-line bg-white">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-ui-kids px-4 py-3 text-ui-body font-semibold text-kids-ink transition-colors duration-150 hover:bg-kids-cream focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kids-ink [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 truncate">Qualifications and review notes</span>
              <ChevronDown className="h-5 w-5 shrink-0 text-kids-ink/45 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <div className="space-y-4 px-4 pb-4 text-ui-body text-kids-ink">
              <dl className="space-y-3">
                {profile?.safetyNotes && (
                  <div>
                    <dt className="font-semibold">RUXs review notes</dt>
                    <dd className="text-kids-muted">{profile.safetyNotes}</dd>
                  </div>
                )}
                {profile?.qualifications && (
                  <div>
                    <dt className="font-semibold">Qualifications (as stated by the teacher)</dt>
                    <dd className="text-kids-muted">{profile.qualifications}</dd>
                  </div>
                )}
                {profile?.specialties && profile.specialties.length > 0 && (
                  <div>
                    <dt className="font-semibold">Specialties</dt>
                    <dd className="text-kids-muted">{profile.specialties.join(", ")}</dd>
                  </div>
                )}
              </dl>
              {embed && (
                <div className="aspect-video w-full overflow-hidden rounded-ui-control bg-black">
                  <iframe src={embed} title={`${vendor.name} preview`} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" className="h-full w-full border-0" />
                </div>
              )}
              <FileLinks title="Certificates" icon={FileBadge} urls={profile?.certificates ?? []} noun="Certificate" />
              <FileLinks title="Studio photos" icon={ImageIcon} urls={profile?.galleryImages ?? []} noun="Photo" />
            </div>
          </details>
        </Section>
      )}

      <Section title="Parent reviews" tone="kids">
        {reviews.length === 0 ? (
          <p className="text-ui-body text-kids-muted">No reviews yet. Parents can review after a completed class.</p>
        ) : (
          <div className="space-y-3">
            <ReviewItems items={reviews.slice(0, 3)} />
            {reviews.length > 3 && (
              <details className="group">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-ui-control text-ui-body font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink group-open:hidden [&::-webkit-details-marker]:hidden">
                  All {reviews.length} reviews
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </summary>
                <ReviewItems items={reviews.slice(3)} />
              </details>
            )}
          </div>
        )}
      </Section>

      <Section title="Safety" tone="kids" hideTitle>
        <ListGroup tone="kids" label="Safety">
          <KidsSafetyGuarantee />
        </ListGroup>
      </Section>
    </DetailScreen>
  );
}
