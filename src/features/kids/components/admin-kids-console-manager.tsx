"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { EyeOff, ShieldAlert, ShieldCheck, Star } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { formatINR } from "@/core/money";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import { adminModerateKidsReview, adminSetKidsListingLive, adminVetKidsProvider } from "@/features/admin/ops-actions";

interface ProviderRow {
  vendor: { id: string; name: string; slug: string; area: string; status: string };
  profile: {
    verificationStatus: string;
    safetyReviewStatus: string;
    safetyNotes: string | null;
    qualifications: string | null;
    experienceYears: number | null;
  } | null;
}

interface PassRow {
  id: string;
  name: string;
  description: string | null;
  creditsTotal: number;
  pricePaise: number;
  validityDays: number;
  isActive: boolean;
}

interface ReviewRow {
  review: { id: string; rating: number; reviewText: string | null; moderationStatus: string; createdAt: Date };
  vendor: { name: string; slug: string };
}

interface ClassRow {
  id: string;
  title: string;
  pricePaise: number;
  isActive: boolean;
  vendorName: string;
  vendorSlug: string;
}

interface WorkshopRow {
  id: string;
  title: string;
  pricePaise: number;
  state: string;
  startDate: string;
  vendorName: string;
  vendorSlug: string;
}

type Tab = "providers" | "listings" | "reviews" | "passes";
type VerificationStatus = "pending" | "approved" | "rejected" | "suspended";
type SafetyStatus = "pending" | "passed" | "flagged";

const VERIFICATION: VerificationStatus[] = ["pending", "approved", "rejected", "suspended"];
const SAFETY: SafetyStatus[] = ["pending", "passed", "flagged"];
// Fail closed: an unknown or missing status is shown as pending, never as approved/passed.
const asVerification = (v: string | undefined): VerificationStatus => ((VERIFICATION as string[]).includes(v ?? "") ? (v as VerificationStatus) : "pending");
const asSafety = (v: string | undefined): SafetyStatus => ((SAFETY as string[]).includes(v ?? "") ? (v as SafetyStatus) : "pending");

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const select = "mt-1 min-h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
const chip = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold";

/** Where a provider stands, in the words an operator needs: what parents see and what is still missing. */
function providerState(p: ProviderRow): { text: string; tone: string; live: boolean; rank: number } {
  const v = p.profile?.verificationStatus;
  const s = p.profile?.safetyReviewStatus;
  if (p.vendor.status !== "active") return { text: "Store not active yet", tone: "bg-app-canvas text-muted", live: false, rank: 2 };
  if (v === "approved" && s === "passed") return { text: "Live for parents", tone: "bg-mint text-good", live: true, rank: 4 };
  if (v === "rejected") return { text: "Rejected", tone: "bg-blush text-bad", live: false, rank: 3 };
  if (v === "suspended") return { text: "Suspended", tone: "bg-blush text-bad", live: false, rank: 3 };
  if (s === "flagged") return { text: "Safety flagged", tone: "bg-blush text-bad", live: false, rank: 1 };
  if (v === "approved") return { text: "Needs safety review", tone: "bg-butter text-warn", live: false, rank: 0 };
  return { text: "Needs vetting", tone: "bg-butter text-warn", live: false, rank: 0 };
}

export function AdminKidsConsoleManager({
  initialTab = "providers",
  providers,
  classes,
  workshops,
  passes,
  reviews,
}: {
  initialTab?: Tab;
  providers: ProviderRow[];
  classes: ClassRow[];
  workshops: WorkshopRow[];
  passes: PassRow[];
  reviews: ReviewRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  // Keep the open tab in the URL, so a reload or a data refresh comes back to it.
  const pickTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", next === "providers" ? "/admin/kids" : `/admin/kids?tab=${next}`);
  };
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Vetting dialog
  const [vetting, setVetting] = useState<ProviderRow | null>(null);
  const [status, setStatus] = useState<VerificationStatus>("pending");
  const [safety, setSafety] = useState<SafetyStatus>("pending");
  const [notes, setNotes] = useState("");
  // "Take down" dialog for a review or a listing: both need a reason.
  const [takedown, setTakedown] = useState<{ kind: "review" | "service" | "workshop"; id: string; label: string } | null>(null);
  const [reason, setReason] = useState("");

  const sorted = [...providers].sort((a, b) => providerState(a).rank - providerState(b).rank || a.vendor.name.localeCompare(b.vendor.name));
  const toVet = providers.filter((p) => providerState(p).rank === 0 || providerState(p).rank === 1).length;
  const hidden = reviews.filter((r) => r.review.moderationStatus === "hidden").length;
  const needsNotes = status === "rejected" || status === "suspended" || safety === "flagged";

  const openVetting = (p: ProviderRow) => {
    setVetting(p);
    setStatus(asVerification(p.profile?.verificationStatus));
    setSafety(asSafety(p.profile?.safetyReviewStatus));
    setNotes(p.profile?.safetyNotes ?? "");
    setError(null);
  };

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string, after?: () => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? "Could not save");
        if (!vetting && !takedown) toast.error(res.error ?? "Could not save");
        return;
      }
      toast.success(done);
      after?.();
      router.refresh();
    });

  const tabs: { id: Tab; label: string; count: string }[] = [
    { id: "providers", label: "Providers", count: toVet ? `${toVet} to vet` : String(providers.length) },
    { id: "listings", label: "Classes and workshops", count: String(classes.length + workshops.length) },
    { id: "reviews", label: "Reviews", count: hidden ? `${reviews.length}, ${hidden} hidden` : String(reviews.length) },
    { id: "passes", label: "Passes", count: String(passes.length) },
  ];

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Kids Zone</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Parents only see a provider after two checks: you approve the provider, and the child safety review passes. Until both are done the provider and everything they list stay hidden.
        </p>
      </div>

      <div role="tablist" aria-label="Kids Zone sections" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`kids-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="kids-panel"
            onClick={() => pickTab(t.id)}
            className={
              "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:min-h-9 sm:text-[13px] " +
              (tab === t.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-muted hover:border-ink/40 hover:text-ink")
            }
          >
            {t.label}
            <span className={"text-xs tabular-nums " + (tab === t.id ? "text-white/80" : "text-muted")}>{t.count}</span>
          </button>
        ))}
      </div>

      <div id="kids-panel" role="tabpanel" aria-labelledby={`kids-tab-${tab}`} className="space-y-3">
        {tab === "providers" &&
          (sorted.length === 0 ? (
            <Empty title="No kids providers yet" hint="Add one from Vendors, New vendor. Vet them here before parents can see them." />
          ) : (
            <ul className="divide-y divide-line rounded-card border border-line bg-surface">
              {sorted.map((p) => {
                const st = providerState(p);
                return (
                  <li key={p.vendor.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/vendors/${p.vendor.id}`} className="text-base font-semibold text-ink hover:underline">
                          {p.vendor.name}
                        </Link>
                        <span className={`${chip} ${st.tone}`}>
                          {st.live ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />}
                          {st.text}
                        </span>
                      </div>
                      <p className="text-sm text-muted">
                        {p.vendor.area} · Approval: {p.profile?.verificationStatus ?? "not started"} · Safety review: {p.profile?.safetyReviewStatus ?? "not started"}
                      </p>
                      <p className="text-sm text-muted">
                        {p.profile?.qualifications || "No qualifications given"}
                        {p.profile?.experienceYears ? ` · ${p.profile.experienceYears} ${p.profile.experienceYears === 1 ? "year" : "years"} of experience` : ""}
                      </p>
                      {p.profile?.safetyNotes && <p className="text-sm text-ink">Notes: {p.profile.safetyNotes}</p>}
                    </div>
                    <button type="button" onClick={() => openVetting(p)} className={buttonClass(st.rank <= 1 ? "dark" : "secondary", "md", "shrink-0")}>
                      {st.rank <= 1 ? "Vet provider" : "Change decision"}
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}

        {tab === "listings" &&
          (classes.length + workshops.length === 0 ? (
            <Empty title="Nothing listed yet" hint="Classes and workshops show here once a provider adds them in their panel." />
          ) : (
            <>
              <p className="text-sm text-muted">Take a listing off the parent app without deleting it. To edit one, open the provider&apos;s panel.</p>
              <ul className="divide-y divide-line rounded-card border border-line bg-surface">
                {classes.map((c) => (
                  <ListingRow
                    key={c.id}
                    kind="Class"
                    title={c.title}
                    sub={`${c.vendorName} · ${formatINR(c.pricePaise)}`}
                    live={c.isActive}
                    editHref={`/merchant-panel/${c.vendorSlug}/kids`}
                    pending={pending}
                    onHide={() => { setReason(""); setError(null); setTakedown({ kind: "service", id: c.id, label: c.title }); }}
                    onShow={() => act(() => adminSetKidsListingLive({ kind: "service", id: c.id, live: true }), "Class is live again")}
                  />
                ))}
                {workshops.map((w) => (
                  <ListingRow
                    key={w.id}
                    kind="Workshop"
                    title={w.title}
                    sub={`${w.vendorName} · ${formatINR(w.pricePaise)} · starts ${w.startDate}`}
                    live={w.state === "published"}
                    editHref={`/merchant-panel/${w.vendorSlug}/kids`}
                    pending={pending}
                    onHide={() => { setReason(""); setError(null); setTakedown({ kind: "workshop", id: w.id, label: w.title }); }}
                    onShow={() => act(() => adminSetKidsListingLive({ kind: "workshop", id: w.id, live: true }), "Workshop is live again")}
                  />
                ))}
              </ul>
            </>
          ))}

        {tab === "reviews" &&
          (reviews.length === 0 ? (
            <Empty title="No parent reviews yet" hint="Reviews show here after parents rate a class or workshop." />
          ) : (
            <ul className="divide-y divide-line rounded-card border border-line bg-surface">
              {reviews.map(({ review, vendor }) => {
                const isHidden = review.moderationStatus === "hidden";
                return (
                  <li key={review.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{vendor.name}</span>
                        <span className="flex items-center gap-0.5" role="img" aria-label={`${review.rating} out of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star key={s} aria-hidden="true" className={`h-3.5 w-3.5 ${s <= review.rating ? "fill-warn text-warn" : "text-line"}`} />
                          ))}
                        </span>
                        <span className={`${chip} ${isHidden ? "bg-blush text-bad" : "bg-mint text-good"}`}>{isHidden ? "Hidden from parents" : "Public"}</span>
                      </div>
                      <p className={"text-sm " + (review.reviewText ? "text-ink" : "text-muted")}>{review.reviewText || "Rating only, no text."}</p>
                      <p className="text-xs text-muted">Posted {dateFmt.format(new Date(review.createdAt))}</p>
                    </div>
                    {isHidden ? (
                      <button type="button" disabled={pending} onClick={() => act(() => adminModerateKidsReview({ reviewId: review.id, status: "published" }), "Review is public again")} className={buttonClass("secondary", "md", "shrink-0")}>
                        Show again
                      </button>
                    ) : (
                      <button type="button" disabled={pending} onClick={() => { setReason(""); setError(null); setTakedown({ kind: "review", id: review.id, label: `review of ${vendor.name}` }); }} className={buttonClass("danger", "md", "shrink-0")}>
                        <EyeOff className="h-4 w-4" aria-hidden="true" /> Hide
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}

        {tab === "passes" &&
          (passes.length === 0 ? (
            <Empty title="No passes yet" hint="Holiday passes are set up in the database for now." />
          ) : (
            <ul className="divide-y divide-line rounded-card border border-line bg-surface">
              {passes.map((pass) => (
                <li key={pass.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{pass.name}</p>
                    <p className="text-sm text-muted">
                      {pass.creditsTotal} {pass.creditsTotal === 1 ? "credit" : "credits"} · valid {pass.validityDays} days
                      {pass.description ? ` · ${pass.description}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums text-ink">{formatINR(pass.pricePaise)}</span>
                    <span className={`${chip} ${pass.isActive ? "bg-mint text-good" : "bg-app-canvas text-muted"}`}>{pass.isActive ? "On sale" : "Off"}</span>
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </div>

      <AdminDialog
        open={!!vetting}
        onClose={() => setVetting(null)}
        title={vetting ? `Vet ${vetting.vendor.name}` : ""}
        description="Parents see this provider only when it is approved and the safety review has passed."
        tone="accent"
        icon={<ShieldCheck className="h-5 w-5" />}
        busy={pending}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!vetting) return;
            act(
              () => adminVetKidsProvider({ vendorId: vetting.vendor.id, status, safetyReviewStatus: safety, safetyNotes: notes.trim() || undefined }),
              status === "approved" && safety === "passed" ? "Provider is live for parents" : "Decision saved",
              () => setVetting(null)
            );
          }}
        >
          <div>
            <label htmlFor="kids-verify-status" className="block text-sm font-medium text-ink">1. Provider approval</label>
            <select id="kids-verify-status" value={status} onChange={(e) => setStatus(asVerification(e.target.value))} className={select}>
              <option value="pending">Pending</option>
              <option value="approved">Approved (identity and qualifications checked)</option>
              <option value="rejected">Rejected (requirements not met)</option>
              <option value="suspended">Suspended (paused for now)</option>
            </select>
          </div>
          <div>
            <label htmlFor="kids-verify-safety" className="block text-sm font-medium text-ink">2. Child safety review</label>
            <select id="kids-verify-safety" value={safety} onChange={(e) => setSafety(asSafety(e.target.value))} className={select}>
              <option value="pending">Pending</option>
              <option value="passed">Passed (background and premises checked)</option>
              <option value="flagged">Flagged (a concern was found)</option>
            </select>
          </div>
          <div>
            <label htmlFor="kids-verify-notes" className="block text-sm font-medium text-ink">
              Notes (admins only){needsNotes ? ", required" : ""}
            </label>
            <Textarea id="kids-verify-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} required={needsNotes} minLength={needsNotes ? 5 : undefined} rows={3} placeholder="e.g. ID checked, studio visited on 15 Oct" className="mt-1" />
          </div>
          <p className="rounded-control bg-app-canvas px-3 py-2 text-sm text-ink">
            {status === "approved" && safety === "passed" ? "After saving: parents can see and book this provider." : "After saving: parents can't see this provider."}
          </p>
          {error && <p role="alert" className="rounded-control bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => setVetting(null)} className={buttonClass("secondary", "md")}>Cancel</button>
            <button type="submit" disabled={pending} className={buttonClass("dark", "md")}>{pending ? "Saving…" : "Save decision"}</button>
          </div>
        </form>
      </AdminDialog>

      <AdminDialog
        open={!!takedown}
        onClose={() => setTakedown(null)}
        title={takedown ? (takedown.kind === "review" ? "Hide this review?" : `Take "${takedown.label}" off the app?`) : ""}
        description={takedown?.kind === "review" ? "Parents stop seeing it on the provider's page. It is kept and you can show it again." : "Parents stop seeing it and can't book it. Existing bookings are not changed. You can put it back any time."}
        icon={<EyeOff className="h-5 w-5" />}
        busy={pending}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!takedown) return;
            const t = takedown;
            act(
              () => (t.kind === "review" ? adminModerateKidsReview({ reviewId: t.id, status: "hidden", reason: reason.trim() }) : adminSetKidsListingLive({ kind: t.kind, id: t.id, live: false, reason: reason.trim() })),
              t.kind === "review" ? "Review hidden" : "Listing taken off the app",
              () => setTakedown(null)
            );
          }}
        >
          <div>
            <label htmlFor="kids-takedown-reason" className="mb-1.5 block text-sm font-medium text-ink">Reason (kept in the activity log)</label>
            <Textarea id="kids-takedown-reason" required minLength={5} maxLength={200} rows={2} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
          </div>
          {error && <p role="alert" className="rounded-control bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => setTakedown(null)} className={buttonClass("secondary", "md")}>Cancel</button>
            <button type="submit" disabled={pending || reason.trim().length < 5} className={buttonClass("danger", "md")}>{pending ? "Saving…" : takedown?.kind === "review" ? "Hide review" : "Take off the app"}</button>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}

function Empty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>
    </div>
  );
}

function ListingRow({ kind, title, sub, live, editHref, pending, onHide, onShow }: { kind: string; title: string; sub: string; live: boolean; editHref: string; pending: boolean; onHide: () => void; onShow: () => void }) {
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ink">{title}</span>
          <span className={`${chip} ${live ? "bg-mint text-good" : "bg-app-canvas text-muted"}`}>{live ? "Live" : "Not published"}</span>
        </div>
        <p className="text-sm text-muted">
          {kind} · {sub}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Link href={editHref} className={buttonClass("secondary", "md")}>Edit in panel</Link>
        {live ? (
          <button type="button" disabled={pending} onClick={onHide} className={buttonClass("danger", "md")}>Take off</button>
        ) : (
          <button type="button" disabled={pending} onClick={onShow} className={buttonClass("secondary", "md")}>Put back</button>
        )}
      </div>
    </li>
  );
}
