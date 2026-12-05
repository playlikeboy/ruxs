"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, PackageCheck, Send, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { formatINR } from "@/core/money";
import { canForwardStoreOrder } from "@/core/store";
import { STORE_BULK_FROM, waitLabel, type StoreBulkStatus } from "@/core/store-ops";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import { bulkForwardStoreOrders } from "../admin-actions";
import { bulkUpdateStoreOrderStatus } from "../seller-order-actions";
import type { SellerOrderRow } from "../seller-orders";
import { DialogButtons, ErrorNote, selectInput } from "./seller-ui";
import { StorePaymentBadge, StoreStatusBadge, istDateTime } from "./store-labels";
import { useStoreAction } from "./use-store-action";

type Skipped = { orderId: string; orderNumber: string | null; error: string };
type Task = StoreBulkStatus | "forward" | "slip" | "invoice";

const STEP: Record<StoreBulkStatus, { verb: string; confirm: string; busy: string; done: string; icon: React.ReactNode }> = {
  packed: { verb: "Mark packed", confirm: "Mark packed", busy: "Saving…", done: "marked packed", icon: <PackageCheck className="h-5 w-5" /> },
  out_for_delivery: { verb: "Send out for delivery", confirm: "Send out", busy: "Sending…", done: "sent out for delivery", icon: <Truck className="h-5 w-5" /> },
  delivered: { verb: "Mark delivered", confirm: "Mark delivered", busy: "Saving…", done: "marked delivered", icon: <CheckCircle2 className="h-5 w-5" /> },
};

const WAIT_STEP = { pack: "to be packed", dispatch: "to be sent out", deliver: "on the way" } as const;

const plural = (n: number, one = "order", many = "orders") => `${n} ${n === 1 ? one : many}`;

/**
 * Order rows with a tick box each and one bar that acts on the ticked ones:
 * move them a step, forward them to a partner, or print their sheets. Every
 * change asks first and says which ticked orders it will leave alone.
 */
export function StoreOrdersList({ rows, partners }: { rows: SellerOrderRow[]; partners: { id: string; name: string }[] }) {
  const { pending, error, setError, run } = useStoreAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [task, setTask] = useState<Task | "">("");
  const [dialog, setDialog] = useState<StoreBulkStatus | "forward" | null>(null);
  const [partnerId, setPartnerId] = useState("");
  const [skipped, setSkipped] = useState<{ what: string; rows: Skipped[] } | null>(null);

  const ticked = rows.filter((r) => picked.includes(r.id));
  const allPicked = rows.length > 0 && ticked.length === rows.length;
  const fits = (t: Task) => (t === "slip" || t === "invoice" ? ticked : t === "forward" ? ticked.filter((r) => canForwardStoreOrder(r.status)) : ticked.filter((r) => r.status === STORE_BULK_FROM[t]));
  const eligible = dialog ? fits(dialog) : [];
  const left = ticked.length - eligible.length;
  const cash = dialog === "delivered" ? eligible.reduce((n, r) => n + r.codToCollectPaise, 0) : 0;
  const cashOrders = dialog === "delivered" ? eligible.filter((r) => r.codToCollectPaise > 0).length : 0;

  const close = () => {
    if (pending) return;
    setDialog(null);
    setError(null);
  };

  function start() {
    if (!task) return;
    const list = fits(task);
    if (list.length === 0) return;
    setSkipped(null);
    if (task === "slip" || task === "invoice") {
      window.open(`/seller-portal/orders/print?doc=${task}&ids=${encodeURIComponent(list.map((r) => r.id).join(","))}`, "_blank", "noopener");
      return;
    }
    setDialog(task);
  }

  function move(to: StoreBulkStatus) {
    run(() => bulkUpdateStoreOrderStatus({ orderIds: eligible.map((r) => r.id), to }), {
      success: (r) =>
        `${plural(r.moved)} ${STEP[to].done}${r.codCollectedPaise > 0 ? `, ${formatINR(r.codCollectedPaise)} cash recorded` : ""}${r.skipped.length ? `, ${r.skipped.length} skipped` : ""}`,
      onOk: (r) => {
        setSkipped(r.skipped.length ? { what: `Not ${STEP[to].done}`, rows: r.skipped } : null);
        setPicked([]);
        setTask("");
        setDialog(null);
      },
    });
  }

  function forward() {
    run(() => bulkForwardStoreOrders({ orderIds: eligible.map((r) => r.id), partnerId: partnerId || undefined }), {
      success: (r) => `${r.forwarded} forwarded, ${r.emailed} emailed${r.skipped.length ? `, ${r.skipped.length} skipped` : ""}`,
      onOk: (r) => {
        setSkipped(r.skipped.length ? { what: "Not forwarded", rows: r.skipped } : null);
        setPicked([]);
        setTask("");
        setDialog(null);
      },
    });
  }

  const tasks: { v: Task; t: string }[] = [
    { v: "packed", t: "Mark packed" },
    { v: "out_for_delivery", t: "Send out for delivery" },
    { v: "delivered", t: "Mark delivered" },
    ...(partners.length > 0 ? [{ v: "forward" as const, t: "Forward to a partner" }] : []),
    { v: "slip", t: "Print packing slips" },
    { v: "invoice", t: "Print invoices" },
  ];
  const chosen = task ? fits(task).length : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-surface p-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 pr-1 text-sm font-medium text-ink">
          <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? [] : rows.map((r) => r.id))} className="h-5 w-5 accent-[var(--color-accent)]" />
          {ticked.length === 0 ? "Tick all on this page" : <span className="tabular-nums">{ticked.length} ticked</span>}
        </label>
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label htmlFor="bulk-task" className="sr-only">
            What to do with the ticked orders
          </label>
          <select id="bulk-task" value={task} onChange={(e) => setTask(e.target.value as Task | "")} disabled={ticked.length === 0} className={selectInput + " min-w-0 max-w-none flex-1 disabled:opacity-60 sm:w-64 sm:flex-none"}>
            <option value="">{ticked.length === 0 ? "Tick orders to act on them" : "Choose what to do"}</option>
            {tasks.map((t) => {
              const n = fits(t.v).length;
              return (
                <option key={t.v} value={t.v} disabled={ticked.length > 0 && n === 0}>
                  {t.t}
                  {ticked.length > 0 ? ` (${n})` : ""}
                </option>
              );
            })}
          </select>
          <button type="button" disabled={pending || !task || chosen === 0} onClick={start} className={buttonClass("dark", "md")}>
            {task === "slip" || task === "invoice" ? "Open to print" : "Continue"}
          </button>
        </div>
      </div>

      {!dialog && <ErrorNote>{error}</ErrorNote>}
      {skipped && (
        <div role="status" className="rounded-card border border-line bg-butter px-4 py-3 text-sm text-warn">
          <p className="font-semibold">{skipped.what}</p>
          <ul className="mt-1 space-y-0.5">
            {skipped.rows.map((s) => (
              <li key={s.orderId}>
                <span className="font-semibold tabular-nums">{s.orderNumber ?? "Order"}</span>: {s.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="divide-y divide-line rounded-card border border-line bg-surface">
        {rows.map((r) => {
          const on = picked.includes(r.id);
          const place = [r.shipCity, r.shipState, r.shipPincode].filter(Boolean).join(", ");
          const w = r.wait;
          return (
            <li key={r.id} className="flex items-stretch">
              <label className="flex w-12 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setPicked(on ? picked.filter((id) => id !== r.id) : [...picked, r.id])}
                  aria-label={`Tick order ${r.orderNumber}`}
                  className="h-5 w-5 accent-[var(--color-accent)]"
                />
              </label>
              <Link
                href={`/seller-portal/orders/${r.id}`}
                className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-3 pr-3 transition hover:bg-bg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold tabular-nums text-ink">{r.orderNumber}</span>
                  <span className="block truncate text-xs text-muted">
                    {r.customerName} · <span className="tabular-nums">{r.phone}</span> · {r.itemCount} {r.itemCount === 1 ? "item" : "items"}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {istDateTime(r.createdAt)}
                    {place ? ` · ${place}` : ""}
                  </span>
                </span>
                <span className="text-right text-sm font-semibold tabular-nums text-ink sm:order-last sm:w-24">{formatINR(r.totalPaise)}</span>
                <span className="col-span-2 flex flex-wrap gap-1 sm:col-span-1 sm:max-w-[26rem] sm:justify-end">
                  <StoreStatusBadge status={r.status} />
                  <StorePaymentBadge status={r.paymentStatus} mode={r.paymentMode} />
                  {r.partnerName ? <Badge tone="neutral">With {r.partnerName}</Badge> : partners.length > 0 && canForwardStoreOrder(r.status) ? <Badge tone="warn">Not forwarded</Badge> : null}
                  {w && w.level !== "ok" && (
                    <Badge tone={w.level === "late" ? "bad" : "warn"} className="tabular-nums">
                      {w.level === "late" ? "Late" : "Due soon"} · {waitLabel(w.hours)} {WAIT_STEP[w.step]}
                    </Badge>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {(["packed", "out_for_delivery", "delivered"] as const).map((to) => (
        <AdminDialog
          key={to}
          open={dialog === to}
          onClose={close}
          busy={pending}
          tone="accent"
          icon={STEP[to].icon}
          title={`${STEP[to].verb}: ${plural(eligible.length)}?`}
          description={
            to === "packed"
              ? "Each one moves from New to Packed. Nothing is sent to the household."
              : to === "out_for_delivery"
                ? "Each household gets the on-the-way email. No tracking number is added here: open an order first if it needs one."
                : "Each household gets the delivered email."
          }
        >
          <div className="space-y-3">
            {to === "delivered" && cash > 0 && (
              <p className="rounded-[10px] bg-butter px-3 py-2 text-sm text-warn">
                {plural(cashOrders, "order is", "orders are")} cash on delivery. This records <span className="font-semibold tabular-nums">{formatINR(cash)}</span> as collected. Confirm the cash is in hand first.
              </p>
            )}
            <p className="break-words text-xs tabular-nums text-muted">{eligible.map((r) => r.orderNumber).join(", ")}</p>
            {left > 0 && (
              <p className="text-sm text-muted">
                {plural(left, "ticked order is", "ticked orders are")} at another step and will be left alone.
              </p>
            )}
            <ErrorNote>{error}</ErrorNote>
            <DialogButtons pending={pending} onCancel={close} onConfirm={() => move(to)} confirm={`${STEP[to].confirm} (${eligible.length})`} busyText={STEP[to].busy} />
          </div>
        </AdminDialog>
      ))}

      <AdminDialog
        open={dialog === "forward"}
        onClose={close}
        busy={pending}
        tone="accent"
        icon={<Send className="h-5 w-5" />}
        title={`Forward ${plural(eligible.length)}?`}
        description="The partner gets an email for each order with the items, address, phone and cash to collect. An order already with another partner is moved."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            forward();
          }}
        >
          <div>
            <label htmlFor="bulk-partner" className="mb-1 block text-sm font-medium text-ink">
              Forward to
            </label>
            <select id="bulk-partner" value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className={selectInput + " w-full max-w-none"}>
              <option value="">Best match for each order</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <p className="break-words text-xs tabular-nums text-muted">{eligible.map((r) => r.orderNumber).join(", ")}</p>
          {left > 0 && <p className="text-sm text-muted">{plural(left, "ticked order is", "ticked orders are")} already out or finished and will be left alone.</p>}
          <ErrorNote>{error}</ErrorNote>
          <DialogButtons pending={pending} onCancel={close} confirm={`Forward (${eligible.length})`} busyText="Forwarding…" />
        </form>
      </AdminDialog>
    </div>
  );
}
