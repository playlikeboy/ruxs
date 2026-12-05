"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, CheckCircle2, IndianRupee, PackageCheck, Truck, Undo2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Textarea, Toggle } from "@/components/ui/field";
import { formatINR } from "@/core/money";
import { AdminDialog } from "@/features/admin/components/admin-dialog";
import { refundStoreOrder, updateStoreOrderDetails, updateStoreOrderStatus } from "../actions";
import { addStoreOrderNote, markStoreOrderReturned } from "../seller-order-actions";
import { DialogButtons } from "./seller-ui";
import type { StoreOrderStatus, StorePaymentMode, StorePaymentStatus } from "../types";

type Dialog = "out_for_delivery" | "delivered" | "cancelled" | "returned" | "refund";

const errorBox = "rounded-[10px] bg-blush px-3 py-2 text-sm font-medium text-bad";

/** Next-step buttons for a store order, with confirm dialogs for dispatch, delivery, cancel, return and refund. */
export function StoreOrderActions({
  orderId,
  orderNumber,
  nextStatuses,
  paymentMode,
  paymentStatus,
  totalPaise,
  canRefund,
  courier: initialCourier,
  trackingNumber: initialTracking,
  partnerName = null,
  hasOpenReturn = false,
  delivered = false,
}: {
  orderId: string;
  orderNumber: string;
  nextStatuses: StoreOrderStatus[];
  paymentMode: StorePaymentMode;
  paymentStatus: StorePaymentStatus;
  totalPaise: number;
  canRefund: boolean;
  courier: string | null;
  trackingNumber: string | null;
  /** The partner holding this order, if its order sheet reached them. */
  partnerName?: string | null;
  /** A return request is waiting: the order is closed through it, not from here. */
  hasOpenReturn?: boolean;
  /** The parcel reached the household (so a return means cash or a payment to give back). */
  delivered?: boolean;
}) {
  const router = useRouter();
  const [restock, setRestock] = useState(true);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [courier, setCourier] = useState(initialCourier ?? "");
  const [tracking, setTracking] = useState(initialTracking ?? "");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const close = () => {
    if (pending) return;
    setDialog(null);
    setError(null);
  };

  function markReturned() {
    setError(null);
    start(async () => {
      let res: Awaited<ReturnType<typeof markStoreOrderReturned>>;
      try {
        res = await markStoreOrderReturned({ orderId, restock });
      } catch {
        res = { ok: false, error: "Could not reach the server. Check your connection and try again." };
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`Marked returned. ${res.restocked ? "Stock put back." : "Stock not changed."}${res.paymentStatus === "refund_due" ? " Refund is due." : ""}`);
      setDialog(null);
      router.refresh();
    });
  }

  function move(to: "packed" | "out_for_delivery" | "delivered" | "cancelled") {
    setError(null);
    start(async () => {
      let res: Awaited<ReturnType<typeof updateStoreOrderStatus>>;
      try {
        res = await updateStoreOrderStatus({
          orderId,
          to,
          courier: to === "out_for_delivery" ? courier : undefined,
          trackingNumber: to === "out_for_delivery" ? tracking : undefined,
          cancelReason: to === "cancelled" ? reason : undefined,
        });
      } catch {
        res = { ok: false, error: "Could not reach the server. Check your connection and try again." };
      }
      if (!res.ok) {
        if (dialog) setError(res.error);
        else toast.error(res.error);
        return;
      }
      toast.success(
        to === "packed" ? "Marked packed" : to === "out_for_delivery" ? "Out for delivery. Household emailed." : to === "delivered" ? "Marked delivered" : "Order cancelled. Stock put back."
      );
      setDialog(null);
      setReason("");
      router.refresh();
    });
  }

  function refund() {
    setError(null);
    start(async () => {
      let res: Awaited<ReturnType<typeof refundStoreOrder>>;
      try {
        res = await refundStoreOrder({ orderId, note: note || undefined });
      } catch {
        res = { ok: false, error: "Could not reach the server. The refund may or may not have gone through: reload this page before trying again." };
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.refundId ? `Refund sent (${res.refundId})` : "Refund recorded");
      setDialog(null);
      setNote("");
      router.refresh();
    });
  }

  const forward = nextStatuses.filter((s) => s === "packed" || s === "out_for_delivery" || s === "delivered");
  const canCancel = nextStatuses.includes("cancelled");
  const canReturn = nextStatuses.includes("returned") && !hasOpenReturn;
  const total = formatINR(totalPaise);

  if (forward.length === 0 && !canCancel && !canReturn && !canRefund) {
    return <p className="text-sm text-muted">No further steps for this order.</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {forward.includes("packed") && (
        <button type="button" disabled={pending} aria-busy={pending} onClick={() => move("packed")} className={buttonClass("primary", "md")}>
          <PackageCheck className="h-4 w-4" aria-hidden="true" /> {pending && !dialog ? "Saving…" : "Mark packed"}
        </button>
      )}
      {forward.includes("out_for_delivery") && (
        <button type="button" disabled={pending} onClick={() => setDialog("out_for_delivery")} className={buttonClass("primary", "md")}>
          <Truck className="h-4 w-4" aria-hidden="true" /> Send out for delivery
        </button>
      )}
      {forward.includes("delivered") && (
        <button type="button" disabled={pending} onClick={() => setDialog("delivered")} className={buttonClass("primary", "md")}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Mark delivered
        </button>
      )}
      {canRefund && (
        <button type="button" disabled={pending} onClick={() => setDialog("refund")} className={buttonClass("dark", "md")}>
          <IndianRupee className="h-4 w-4" aria-hidden="true" /> Refund {total}
        </button>
      )}
      {canReturn && (
        <button type="button" disabled={pending} onClick={() => setDialog("returned")} className={buttonClass("secondary", "md")}>
          <Undo2 className="h-4 w-4" aria-hidden="true" /> Mark returned
        </button>
      )}
      {canCancel && (
        <button type="button" disabled={pending} onClick={() => setDialog("cancelled")} className={buttonClass("danger", "md")}>
          <Ban className="h-4 w-4" aria-hidden="true" /> Cancel order
        </button>
      )}

      <AdminDialog
        open={dialog === "out_for_delivery"}
        onClose={close}
        busy={pending}
        tone="accent"
        icon={<Truck className="h-5 w-5" />}
        title="Send out for delivery"
        description="The household gets an email with the tracking number. It says Shipped by RUXs."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            move("out_for_delivery");
          }}
        >
          <Field label="Courier or rider" htmlFor="od-courier" hint="Optional. Only the team sees the courier name.">
            <Input id="od-courier" maxLength={60} value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="RUXs rider" />
          </Field>
          <Field label="Tracking number" htmlFor="od-track" hint="Optional.">
            <Input id="od-track" maxLength={80} value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </Field>
          {error && <p role="alert" className={errorBox}>{error}</p>}
          <DialogButtons pending={pending} onCancel={close} confirm="Send out" busyText="Sending…" />
        </form>
      </AdminDialog>

      <AdminDialog
        open={dialog === "delivered"}
        onClose={close}
        busy={pending}
        tone="accent"
        icon={<CheckCircle2 className="h-5 w-5" />}
        title={`Mark ${orderNumber} delivered?`}
        description={paymentMode === "cod" ? `Confirm the rider collected ${total} in cash. The order becomes paid.` : "The household gets a delivery email."}
      >
        {error && <p role="alert" className={errorBox}>{error}</p>}
        <DialogButtons pending={pending} onCancel={close} onConfirm={() => move("delivered")} confirm={paymentMode === "cod" ? "Delivered, cash collected" : "Mark delivered"} busyText="Saving…" />
      </AdminDialog>

      <AdminDialog
        open={dialog === "cancelled"}
        onClose={close}
        busy={pending}
        icon={<Ban className="h-5 w-5" />}
        title={`Cancel ${orderNumber}?`}
        description={
          paymentStatus === "paid"
            ? "Stock goes back on the shelf, the household gets an email and the order is marked Refund due. Refund it afterwards."
            : "Stock goes back on the shelf and the household gets an email."
        }
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            move("cancelled");
          }}
        >
          {partnerName && (
            <p className="rounded-[10px] bg-butter px-3 py-2 text-sm text-warn">
              This order is with {partnerName}. They get an email telling them not to ship it. If it may already be packed, call them too.
            </p>
          )}
          <Field label="Reason" htmlFor="oc-reason" hint="The household sees this.">
            <Textarea id="oc-reason" required maxLength={200} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Item damaged in our store" />
          </Field>
          {error && <p role="alert" className={errorBox}>{error}</p>}
          <DialogButtons pending={pending} onCancel={close} confirm="Cancel order" busyText="Cancelling…" danger dismiss="Keep order" />
        </form>
      </AdminDialog>

      <AdminDialog
        open={dialog === "returned"}
        onClose={close}
        busy={pending}
        icon={<Undo2 className="h-5 w-5" />}
        title={`Mark ${orderNumber} returned?`}
        description={
          delivered
            ? "For a return agreed outside the app. The household is not emailed."
            : "For a parcel that came back without being delivered. The household is not emailed."
        }
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            markReturned();
          }}
        >
          <Toggle id="ort-restock" label="Put the items back in stock" checked={restock} onChange={setRestock} />
          <p className="text-xs text-muted">Switch this off for damaged or opened items that can&apos;t be sold again.</p>
          <p className="text-sm text-ink">
            {paymentStatus === "paid"
              ? `The order becomes Refund due: ${total} to give back${paymentMode === "online" ? " through Razorpay" : " by hand"}. Refund it as the next step.`
              : "Nothing was paid, so there is nothing to refund."}
          </p>
          {error && <p role="alert" className={errorBox}>{error}</p>}
          <DialogButtons pending={pending} onCancel={close} confirm="Mark returned" busyText="Saving…" danger />
        </form>
      </AdminDialog>

      <AdminDialog
        open={dialog === "refund"}
        onClose={close}
        busy={pending}
        icon={<IndianRupee className="h-5 w-5" />}
        title={`Refund ${total}?`}
        description={
          paymentMode === "online"
            ? "A full refund goes back to the household's original payment method through Razorpay. This can't be undone."
            : "Records that the cash was returned by hand. No money moves through Razorpay."
        }
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            refund();
          }}
        >
          <Field label="Note" htmlFor="or-note" hint="Optional. Saved on the order.">
            <Input id="or-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <p role="alert" className={errorBox}>{error}</p>}
          <DialogButtons pending={pending} onCancel={close} confirm={paymentMode === "online" ? `Refund ${total}` : "Record refund"} busyText="Refunding…" danger />
        </form>
      </AdminDialog>
    </div>
  );
}

/** Courier, tracking and the internal note, without changing status. */
export function StoreOrderDetailsForm({
  orderId,
  courier,
  trackingNumber,
  adminNote,
}: {
  orderId: string;
  courier: string | null;
  trackingNumber: string | null;
  adminNote: string | null;
}) {
  const router = useRouter();
  const [c, setC] = useState(courier ?? "");
  const [t, setT] = useState(trackingNumber ?? "");
  const [n, setN] = useState(adminNote ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          let res: Awaited<ReturnType<typeof updateStoreOrderDetails>>;
          try {
            res = await updateStoreOrderDetails({ orderId, courier: c, trackingNumber: t, adminNote: n });
          } catch {
            res = { ok: false, error: "Could not reach the server. Check your connection and try again." };
          }
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success("Order details saved");
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Courier or rider" htmlFor="sd-courier">
          <Input id="sd-courier" maxLength={60} value={c} onChange={(e) => setC(e.target.value)} />
        </Field>
        <Field label="Tracking number" htmlFor="sd-track">
          <Input id="sd-track" maxLength={80} value={t} onChange={(e) => setT(e.target.value)} />
        </Field>
      </div>
      <Field label="Pinned note" htmlFor="sd-note" hint="One standing note for this order, shown to the team only. Saving replaces it.">
        <Textarea id="sd-note" maxLength={1000} rows={3} value={n} onChange={(e) => setN(e.target.value)} />
      </Field>
      {error && <p role="alert" className={errorBox}>{error}</p>}
      <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass("secondary", "md")}>
        {pending ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

/** Adds a dated, signed note to the order's history. Notes can't be edited or removed afterwards. */
export function OrderNoteForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          let res: Awaited<ReturnType<typeof addStoreOrderNote>>;
          try {
            res = await addStoreOrderNote({ orderId, note });
          } catch {
            res = { ok: false, error: "Could not reach the server. Check your connection and try again." };
          }
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success("Note added");
          setNote("");
          router.refresh();
        });
      }}
    >
      <Field label="Add an internal note" htmlFor="on-note" hint="Saved with your name and the time. Only the team sees it. It can't be changed later.">
        <Textarea id="on-note" required minLength={2} maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Called the household, they want delivery after 5 pm." />
      </Field>
      {error && <p role="alert" className={errorBox}>{error}</p>}
      <button type="submit" disabled={pending || note.trim().length < 2} aria-busy={pending} className={buttonClass("secondary", "md")}>
        {pending ? "Adding…" : "Add note"}
      </button>
    </form>
  );
}
