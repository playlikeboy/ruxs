"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Field, Input, Select } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button";
import { ImageUpload } from "@/components/ui/image-upload";
import { deleteBannerAction, saveBannerAction } from "../actions";
import { BANNER_TONES } from "../schemas";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import { HeroCarousel, type HeroSlide } from "./hero-carousel";

export interface BannerRow extends HeroSlide {
  sort: number;
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
}

interface Draft {
  id?: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  href: string;
  ctaLabel: string;
  tone: (typeof BANNER_TONES)[number];
  sort: number;
  isActive: boolean;
  /** datetime-local values, India time */
  startsAt: string;
  endsAt: string;
}

const istInput = (d: Date | null) =>
  d ? new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16) : "";
const toIso = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : "");
const blank = (sort: number): Draft => ({ title: "", subtitle: "", imageUrl: "", href: "/app", ctaLabel: "", tone: "peach", sort, isActive: true, startsAt: "", endsAt: "" });
const fromRow = (b: BannerRow): Draft => ({
  id: b.id,
  title: b.title,
  subtitle: b.subtitle ?? "",
  imageUrl: b.imageUrl ?? "",
  href: b.href,
  ctaLabel: b.ctaLabel ?? "",
  tone: (BANNER_TONES as readonly string[]).includes(b.tone) ? (b.tone as Draft["tone"]) : "peach",
  sort: b.sort,
  isActive: b.isActive,
  startsAt: istInput(b.startsAt),
  endsAt: istInput(b.endsAt),
});
const TONE_BG: Record<string, string> = { peach: "bg-peach", mint: "bg-mint", butter: "bg-butter", blush: "bg-blush" };

/** What households see right now, in a word: the schedule can hide an "on" slide. */
function slideState(b: { isActive: boolean; startsAt: Date | null; endsAt: Date | null }, now: number): { text: string; tone: string } {
  if (!b.isActive) return { text: "Hidden", tone: "bg-app-canvas text-muted" };
  if (b.endsAt && b.endsAt.getTime() <= now) return { text: "Ended", tone: "bg-app-canvas text-muted" };
  if (b.startsAt && b.startsAt.getTime() > now) return { text: "Scheduled", tone: "bg-butter text-warn" };
  return { text: "Showing", tone: "bg-mint text-good" };
}
const when = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function BannerManager({ rows }: { rows: BannerRow[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [removing, setRemoving] = useState<BannerRow | null>(null);
  // One clock reading per render pass keeps every row's state consistent.
  const [now] = useState(() => Date.now());
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  function save(d: Draft) {
    setError(null);
    if (d.title.trim().length < 3) return setError("Title is too short");
    if (d.startsAt && d.endsAt && d.startsAt >= d.endsAt) return setError("Hide after must be later than Show from");
    if (!(d.href.startsWith("/") && !d.href.startsWith("//")) && !/^https:\/\/\S+$/i.test(d.href)) return setError("Opens must be a path like /app/category/tiffin or an https:// link");
    start(async () => {
      const res = await saveBannerAction({ ...d, startsAt: toIso(d.startsAt), endsAt: toIso(d.endsAt) });
      if (!res.ok) {
        setError(res.error);
        // Quick Hide/Show from the list has no form to show the error in.
        if (!draft) toast.error(res.error);
        return;
      }
      toast.success(d.id ? "Slide updated" : "Slide added");
      setDraft(null);
      router.refresh();
    });
  }

  function remove(b: BannerRow) {
    start(async () => {
      const res = await deleteBannerAction({ id: b.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Slide deleted");
      setRemoving(null);
      router.refresh();
    });
  }

  if (draft) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
        className="grid gap-6 lg:grid-cols-[1fr_380px]"
      >
        <div className="max-w-xl space-y-4">
          <Field label="Title" htmlFor="b-title"><Input id="b-title" required minLength={3} maxLength={60} autoFocus value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder="Diwali gifts, 20% off" /></Field>
          <Field label="Subtitle" htmlFor="b-sub" hint="One short line. Optional."><Input id="b-sub" maxLength={120} value={draft.subtitle} onChange={(e) => set("subtitle", e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Opens" htmlFor="b-href" hint="A path like /app/category/tiffin, or an https:// link."><Input id="b-href" required value={draft.href} onChange={(e) => set("href", e.target.value)} /></Field>
            <Field label="Button text" htmlFor="b-cta"><Input id="b-cta" maxLength={24} value={draft.ctaLabel} onChange={(e) => set("ctaLabel", e.target.value)} placeholder="Open" /></Field>
          </div>
          <ImageUpload label="Image" hint="Square works best. Optional." value={draft.imageUrl || null} onChange={(url) => set("imageUrl", url ?? "")} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Colour" htmlFor="b-tone">
              <Select id="b-tone" value={draft.tone} onChange={(e) => set("tone", e.target.value as Draft["tone"])}>
                {BANNER_TONES.map((t) => <option key={t} value={t} className="capitalize">{t}</option>)}
              </Select>
            </Field>
            <Field label="Position" htmlFor="b-sort" hint="Lower shows first."><Input id="b-sort" type="number" min={0} max={999} value={draft.sort} onChange={(e) => set("sort", Number(e.target.value))} /></Field>
            <Field label="Visible" htmlFor="b-active">
              <Select id="b-active" value={draft.isActive ? "yes" : "no"} onChange={(e) => set("isActive", e.target.value === "yes")}>
                <option value="yes">Showing</option>
                <option value="no">Hidden</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Show from" htmlFor="b-start" hint="India time. Empty means now."><Input id="b-start" type="datetime-local" value={draft.startsAt} onChange={(e) => set("startsAt", e.target.value)} /></Field>
            <Field label="Hide after" htmlFor="b-end" hint="Empty means never."><Input id="b-end" type="datetime-local" value={draft.endsAt} onChange={(e) => set("endsAt", e.target.value)} /></Field>
          </div>
          {error && <p role="alert" className="rounded-[10px] bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className={buttonClass("primary", "lg")}>{pending ? "Saving…" : draft.id ? "Save slide" : "Add slide"}</button>
            <button type="button" onClick={() => setDraft(null)} className={buttonClass("secondary", "lg")}>Cancel</button>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-muted">Preview, as households see it</p>
          <div className="max-w-[380px]">
            <HeroCarousel slides={[{ id: "preview", title: draft.title || "Your title", subtitle: draft.subtitle || null, imageUrl: draft.imageUrl || null, href: "#", ctaLabel: draft.ctaLabel || null, tone: draft.tone }]} />
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => { setError(null); setDraft(blank(rows.length)); }} className={buttonClass("primary", "md")}>Add slide</button>
      {rows.length === 0 ? (
        <p className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-muted"><span className="block font-semibold text-ink">No slides yet</span>The home screen hides the carousel until you add one.</p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {rows.map((b) => {
            const st = slideState(b, now);
            return (
              <li key={b.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {b.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin-supplied URLs from any host
                    <img src={b.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-control object-cover" />
                  ) : (
                    <span className={`h-12 w-12 shrink-0 rounded-control ${TONE_BG[b.tone] ?? "bg-peach"}`} aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{b.title}</span>
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.tone}`}>{st.text}</span>
                    </span>
                    <span className="block truncate text-xs text-muted">
                      Position {b.sort} · opens {b.href}
                    </span>
                    {(b.startsAt || b.endsAt) && (
                      <span className="block text-xs text-muted">
                        {b.startsAt ? `From ${when(b.startsAt)}` : "From now"}
                        {b.endsAt ? ` until ${when(b.endsAt)}` : ""}
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" disabled={pending} onClick={() => save({ ...fromRow(b), isActive: !b.isActive })} className={buttonClass("secondary", "sm")}>{b.isActive ? "Hide" : "Show"}</button>
                  <button type="button" disabled={pending} onClick={() => { setError(null); setDraft(fromRow(b)); }} className={buttonClass("secondary", "sm")}>Edit</button>
                  <button type="button" disabled={pending} onClick={() => setRemoving(b)} className={buttonClass("danger", "sm")}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AdminDialog open={!!removing} onClose={() => setRemoving(null)} title={removing ? `Delete "${removing.title}"?` : ""} description="The slide is removed from the home screen for good. To take it down for a while, use Hide instead." busy={pending}>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={pending} onClick={() => setRemoving(null)} className={buttonClass("secondary", "md")}>Keep slide</button>
          <button type="button" disabled={pending} onClick={() => removing && remove(removing)} className={buttonClass("danger", "md")}>{pending ? "Deleting…" : "Delete slide"}</button>
        </div>
      </AdminDialog>
    </div>
  );
}
