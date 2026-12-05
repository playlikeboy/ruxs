"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, Eye, EyeOff, ImageOff, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { formatINR } from "@/core/money";
import { discountPercent } from "@/core/store";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import { bulkSetStoreProducts } from "../admin-actions";
import type { AdminStoreProductRow } from "../types";
import { DialogButtons, rowLink } from "./seller-ui";
import { ProductStateBadge, StockBadge } from "./store-labels";
import { useStoreAction } from "./use-store-action";

type BulkAction = "live" | "hide" | "archive";

const COPY: Record<BulkAction, { title: (n: string) => string; body: string; confirm: string; busy: string }> = {
  live: {
    title: (n) => `Make ${n} live?`,
    body: "Households see them in the store right away. Products with no stock show as out of stock.",
    confirm: "Make live",
    busy: "Updating…",
  },
  hide: {
    title: (n) => `Hide ${n}?`,
    body: "Households stop seeing them right away. Nothing is removed, and you can make them live again.",
    confirm: "Hide",
    busy: "Updating…",
  },
  archive: {
    title: (n) => `Archive ${n}?`,
    body: "They are hidden everywhere and leave the main product list. Past orders keep their copy, and you can restore each one later.",
    confirm: "Archive",
    busy: "Archiving…",
  },
};

const check = "h-5 w-5 shrink-0 cursor-pointer rounded-[6px] accent-[var(--color-brand-deep)]";

/** The product list with tick boxes: make live, hide or archive several products at once. */
export function ProductList({ rows, base }: { rows: AdminStoreProductRow[]; base: string }) {
  const { pending, run } = useStoreAction();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState<BulkAction | null>(null);

  // Archived rows can only be restored, one at a time, from their own page.
  const pickable = rows.filter((p) => !p.archivedAt);
  const ids = pickable.filter((p) => picked.has(p.id)).map((p) => p.id);
  const allOn = pickable.length > 0 && ids.length === pickable.length;
  const countText = `${ids.length} ${ids.length === 1 ? "product" : "products"}`;

  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function apply(action: BulkAction) {
    run(() => bulkSetStoreProducts({ productIds: ids, action }), {
      toastError: true,
      success: (r) => {
        const done = action === "live" ? "made live" : action === "hide" ? "hidden" : "archived";
        return `${r.changed} ${done}${r.skipped ? `, ${r.skipped} already that way` : ""}`;
      },
      onOk: () => {
        setAsking(null);
        setPicked(new Set());
      },
    });
  }

  return (
    <div className="space-y-2">
      {pickable.length > 0 && (
        <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-surface px-3 py-1.5">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              className={check}
              checked={allOn}
              ref={(el) => {
                if (el) el.indeterminate = ids.length > 0 && !allOn;
              }}
              onChange={() => setPicked(allOn ? new Set() : new Set(pickable.map((p) => p.id)))}
            />
            {ids.length === 0 ? "Select all on this page" : <span className="tabular-nums">{countText} selected</span>}
          </label>
          {ids.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Actions for the selected products">
              <button type="button" disabled={pending} onClick={() => setAsking("live")} className={buttonClass("secondary", "sm")}>
                <Eye className="h-4 w-4" aria-hidden="true" /> Make live
              </button>
              <button type="button" disabled={pending} onClick={() => setAsking("hide")} className={buttonClass("secondary", "sm")}>
                <EyeOff className="h-4 w-4" aria-hidden="true" /> Hide
              </button>
              <button type="button" disabled={pending} onClick={() => setAsking("archive")} className={buttonClass("danger", "sm")}>
                <Archive className="h-4 w-4" aria-hidden="true" /> Archive
              </button>
              <button type="button" disabled={pending} onClick={() => setPicked(new Set())} className={buttonClass("ghost", "sm")}>
                <X className="h-4 w-4" aria-hidden="true" /> Clear
              </button>
            </div>
          )}
        </div>
      )}

      <ul className="divide-y divide-line rounded-card border border-line bg-surface" aria-busy={pending}>
        {rows.map((p) => {
          const off = discountPercent(p.pricePaise, p.mrpPaise);
          return (
            <li key={p.id} className="flex items-stretch">
              {p.archivedAt ? (
                <span className="w-11 shrink-0" aria-hidden="true" />
              ) : (
                <label className="flex w-11 shrink-0 cursor-pointer items-center justify-center">
                  <input type="checkbox" className={check} checked={picked.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Select ${p.name}`} />
                </label>
              )}
              <Link href={`${base}/${p.id}`} className={`flex min-w-0 flex-1 items-center gap-3 py-3 pr-3 ${rowLink}`}>
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- admin uploads from any host
                  <img src={p.image} alt="" className="h-14 w-14 shrink-0 rounded-[10px] border border-line object-cover" />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[10px] bg-app-canvas text-muted" title="No photo yet">
                    <ImageOff className="h-5 w-5" aria-hidden="true" />
                    <span className="sr-only">No photo</span>
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.sku} · {p.categoryName}
                    {p.brand ? ` · ${p.brand}` : ""}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <ProductStateBadge isActive={p.isActive} archivedAt={p.archivedAt} />
                    {p.isFeatured && <Badge tone="accent">Featured</Badge>}
                    <StockBadge kind={p.stockKind} stock={p.stock} />
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-ink">{formatINR(p.pricePaise)}</span>
                  {p.mrpPaise != null && p.mrpPaise > p.pricePaise && (
                    <span className="block text-xs tabular-nums text-muted">
                      <span className="line-through">{formatINR(p.mrpPaise)}</span>
                      {off > 0 ? ` · ${off}% off` : ""}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <AdminDialog
        open={!!asking}
        onClose={() => !pending && setAsking(null)}
        busy={pending}
        tone={asking === "archive" ? undefined : "accent"}
        icon={asking === "archive" ? <Archive className="h-5 w-5" /> : asking === "hide" ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        title={asking ? COPY[asking].title(countText) : ""}
        description={asking ? COPY[asking].body : ""}
      >
        <DialogButtons
          pending={pending}
          danger={asking === "archive"}
          dismiss="Cancel"
          confirm={asking ? `${COPY[asking].confirm} ${countText}` : ""}
          busyText={asking ? COPY[asking].busy : ""}
          onCancel={() => setAsking(null)}
          onConfirm={() => asking && apply(asking)}
        />
      </AdminDialog>
    </div>
  );
}
