"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Input } from "@/components/ui/field";
import { formatINR } from "@/core/money";
import { adminArchiveCatalogueItem, adminUpdateCatalogueItem } from "@/features/admin/vendor-actions";
import { AdminDialog } from "./admin-dialog";

export interface CatalogueItem {
  kind: "product" | "service" | "kids_service" | "kids_workshop";
  id: string;
  name: string;
  detail: string;
  pricePaise: number;
  live: boolean;
  archived: boolean;
}

function StateChip({ item }: { item: CatalogueItem }) {
  const [label, tone] = item.archived ? ["Archived", "bg-bg text-muted"] : item.live ? ["Live", "bg-good/10 text-good"] : ["Hidden", "bg-warn/10 text-warn"];
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", tone)}>{label}</span>;
}

/** One group of catalogue items (meals, cans, services, classes…) with edit and archive on the merchant's behalf. */
export function VendorCatalogueList({ vendorId, items, noun }: { vendorId: string; items: CatalogueItem[]; noun: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<CatalogueItem | null>(null);
  const [archiving, setArchiving] = useState<CatalogueItem | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [live, setLive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const archivedCount = items.filter((i) => i.archived).length;
  const shown = items.filter((i) => showArchived || !i.archived);

  const open = (item: CatalogueItem) => {
    setEditing(item);
    setName(item.name);
    setPrice(String(item.pricePaise / 100));
    setLive(item.live);
    setError(null);
  };
  const close = () => {
    setEditing(null);
    setArchiving(null);
    setError(null);
  };

  const setArchived = (item: CatalogueItem, archived: boolean) =>
    startTransition(async () => {
      const res = await adminArchiveCatalogueItem({ vendorId, kind: item.kind, itemId: item.id, archived });
      if (!res.ok) {
        if (archived) setError(res.error);
        else toast.error(res.error);
        return;
      }
      toast.success(archived ? "Archived" : "Restored as hidden. Edit it to make it live.");
      close();
      router.refresh();
    });

  return (
    <div className="space-y-2">
      {archivedCount > 0 && (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="h-4 w-4 accent-accent" />
          Show {archivedCount} archived
        </label>
      )}
      {shown.length === 0 ? (
        <p className="rounded-[12px] bg-bg px-3 py-4 text-sm text-muted">{items.length === 0 ? `No ${noun.toLowerCase()} yet.` : `Every item here is archived.`}</p>
      ) : (
        <ul className="divide-y divide-line rounded-[12px] border border-line">
          {shown.map((item) => (
            <li key={item.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 p-3", item.archived && "bg-bg/60")}>
              <div className="min-w-0 flex-1 basis-44">
                <p className={cn("truncate text-sm font-semibold", item.archived ? "text-muted" : "text-ink")}>{item.name}</p>
                {item.detail && <p className="truncate text-xs text-muted">{item.detail}</p>}
              </div>
              <StateChip item={item} />
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <span className="mr-1.5 min-w-16 text-right font-mono text-sm font-semibold tabular-nums text-ink">{formatINR(item.pricePaise)}</span>
                {item.archived ? (
                  <button type="button" disabled={pending} onClick={() => setArchived(item, false)} className={buttonClass("secondary", "md")}>
                    <ArchiveRestore className="h-4 w-4" aria-hidden="true" /> Restore
                  </button>
                ) : (
                  <>
                    <button type="button" disabled={pending} onClick={() => open(item)} aria-label={`Edit ${item.name}`} title="Edit" className={buttonClass("secondary", "md", "w-11 px-0")}>
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        setError(null);
                        setArchiving(item);
                      }}
                      aria-label={`Archive ${item.name}`}
                      title="Archive"
                      className={buttonClass("danger", "md", "w-11 px-0")}
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <AdminDialog open={editing !== null} onClose={close} busy={pending} tone="accent" icon={<Pencil className="h-5 w-5" />} title="Edit item" description="Changes apply to the merchant's live catalogue straight away.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing) return;
            const priceRupees = Number(price.replace(/[₹,\s]/g, ""));
            if (price.trim() === "" || !Number.isFinite(priceRupees) || priceRupees < 0) {
              setError("Enter a price in rupees, e.g. 90 or 90.50");
              return;
            }
            setError(null);
            startTransition(async () => {
              const res = await adminUpdateCatalogueItem({ vendorId, kind: editing.kind, itemId: editing.id, name, priceRupees, live });
              if (!res.ok) setError(res.error);
              else {
                toast.success("Item saved");
                close();
                router.refresh();
              }
            });
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="item-name" className="block text-sm font-medium text-ink">
              Name
            </label>
            <Input id="item-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="item-price" className="block text-sm font-medium text-ink">
              Price (₹)
            </label>
            <Input id="item-price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="font-mono tabular-nums" />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-ink">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} className="h-4 w-4 accent-accent" />
            Live: households can see and order it
          </label>
          {error && (
            <p role="alert" className="text-sm font-medium text-bad">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={pending} onClick={close} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>
              {pending ? "Saving…" : "Save item"}
            </button>
          </div>
        </form>
      </AdminDialog>

      <AdminDialog open={archiving !== null} onClose={close} busy={pending} icon={<Archive className="h-5 w-5" />} title={`Archive ${archiving?.name ?? ""}?`} description="It leaves the store page and can't be ordered. Past orders keep it. You can restore it later.">
        {error && (
          <p role="alert" className="text-sm font-medium text-bad">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" disabled={pending} onClick={close} className={buttonClass("secondary", "md")}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={() => archiving && setArchived(archiving, true)} className={buttonClass("danger", "md")}>
            {pending ? "Archiving…" : "Archive"}
          </button>
        </div>
      </AdminDialog>
    </div>
  );
}
