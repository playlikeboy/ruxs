"use client";

import { useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Star, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { MAX_IMAGE_BYTES } from "@/core/media";
import { uploadImageAction } from "@/features/assets/actions";

const tool =
  "inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-ink transition hover:bg-bg disabled:opacity-30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

/**
 * Product photos in the order households see them. The first one is the cover
 * on product cards. Add, remove, move earlier or later, or make any photo the cover.
 */
export function ProductPhotos({ values, max, onChange, error }: { values: string[]; max: number; onChange: (urls: string[]) => void; error?: string }) {
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const labelId = useId();

  async function add(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    const room = max - values.length;
    if (files.length > room) toast.error(`Only ${room} more ${room === 1 ? "photo fits" : "photos fit"}. The first ${room} ${room === 1 ? "was" : "were"} used.`);
    setLoading(true);
    const urls: string[] = [];
    let skipped = 0;
    try {
      for (const f of files.slice(0, room)) {
        if (!f.type.startsWith("image/") || f.size > MAX_IMAGE_BYTES) {
          skipped++;
          continue;
        }
        const fd = new FormData();
        fd.append("image", f);
        fd.append("name", f.name);
        const res = await uploadImageAction(fd);
        if (res.ok && res.url) urls.push(res.url);
        else skipped++;
      }
    } catch {
      toast.error("Upload failed. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
    if (skipped > 0) toast.error(`${skipped} ${skipped === 1 ? "file was" : "files were"} skipped. Use PNG, JPG or WEBP under 5 MB.`);
    if (urls.length > 0) onChange([...values, ...urls]);
  }

  function move(from: number, to: number) {
    const next = [...values];
    const [url] = next.splice(from, 1);
    next.splice(to, 0, url!);
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p id={labelId} className="text-base font-semibold text-ink">
            Photos
          </p>
          <p className="text-xs text-muted">The first photo is the cover on product cards. Square photos work best. Up to 5 MB each.</p>
        </div>
        <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
          {values.length} of {max}
        </span>
      </div>

      <ul role="list" aria-labelledby={labelId} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {values.map((url, i) => (
          <li key={url} className="overflow-hidden rounded-control border border-line bg-surface">
            <div className="relative aspect-square bg-app-canvas">
              {/* eslint-disable-next-line @next/next/no-img-element -- admin uploads from any host */}
              <img src={url} alt={`Photo ${i + 1}${i === 0 ? ", the cover" : ""}`} className="h-full w-full object-cover" />
              {i === 0 && (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-brand-deep px-2 py-0.5 text-[11px] font-semibold text-white">Cover</span>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-line px-0.5">
              <span className="flex">
                <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} className={tool} aria-label={`Move photo ${i + 1} earlier`}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" disabled={i === values.length - 1} onClick={() => move(i, i + 1)} className={tool} aria-label={`Move photo ${i + 1} later`}>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {i > 0 && (
                  <button type="button" onClick={() => move(i, 0)} className={tool} aria-label={`Make photo ${i + 1} the cover`} title="Make this the cover">
                    <Star className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </span>
              <button type="button" onClick={() => onChange(values.filter((_, j) => j !== i))} className={tool} aria-label={`Remove photo ${i + 1}`}>
                <X className="h-4 w-4 text-bad" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
        {values.length < max && (
          <li>
            <button
              type="button"
              disabled={loading}
              aria-busy={loading}
              onClick={() => fileRef.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed border-line bg-surface text-sm font-medium text-muted transition hover:border-accent/60 hover:text-ink disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" /> : <Upload className="h-5 w-5 text-accent" aria-hidden="true" />}
              {loading ? "Uploading…" : values.length === 0 ? "Add photos" : "Add more"}
            </button>
          </li>
        )}
      </ul>
      {error && (
        <p role="alert" className="text-xs font-medium text-bad">
          {error}
        </p>
      )}
      <input ref={fileRef} type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={add} className="sr-only" tabIndex={-1} aria-hidden="true" />
    </div>
  );
}
