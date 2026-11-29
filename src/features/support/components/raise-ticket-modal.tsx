"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, LifeBuoy, ShieldAlert, X } from "lucide-react";
import { TICKET_CATEGORIES, type TicketCategory } from "@/core/tickets";
import { raiseTicket } from "@/features/support/actions";
import { AppButton } from "@/components/app-ui/button";
import { AppField, inputClass } from "@/components/app-ui/field";
import { actionClass } from "@/components/app-ui/tone";

interface RaiseTicketModalProps {
  defaultCategory?: TicketCategory;
  lockCategory?: boolean;
  vendorId?: string | null;
  vendorName?: string | null;
  orderId?: string | null;
  bookingId?: string | null;
  subscriptionId?: string | null;
  reviewId?: string | null;
  modalTitle?: string;
  triggerText?: string;
  triggerClassName?: string;
  triggerIcon?: React.ReactNode;
  triggerVariant?: "button" | "link" | "compact";
  onSuccess?: (ticketNumber: string) => void;
}

export function RaiseTicketModal({
  defaultCategory = "general_query",
  lockCategory = false,
  vendorId,
  vendorName,
  orderId,
  bookingId,
  subscriptionId,
  reviewId,
  modalTitle,
  triggerText = "Get help",
  triggerClassName,
  triggerIcon,
  triggerVariant = "button",
  onSuccess,
}: RaiseTicketModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<TicketCategory>(defaultCategory);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ticketNumber, setTicketNumber] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  const handleOpen = () => {
    setCategory(defaultCategory);
    setSubject("");
    setDescription("");
    setError(null);
    setTicketNumber(null);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    if (ticketNumber) {
      router.refresh();
    }
  };

  // Escape closes the dialog; focus moves in on open and returns to the trigger on close.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current?.click();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (subject.trim().length < 3) {
      setError("Please enter a subject (at least 3 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setError("Please provide at least 10 characters explaining your issue.");
      return;
    }

    startTransition(async () => {
      let res: Awaited<ReturnType<typeof raiseTicket>>;
      try {
        res = await raiseTicket({
        category,
        subject: subject.trim(),
        description: description.trim(),
        vendorId: vendorId || null,
        vendorName: vendorName || null,
        orderId: orderId || null,
        bookingId: bookingId || null,
        subscriptionId: subscriptionId || null,
        reviewId: reviewId || null,
        });
      } catch {
        setError("Could not submit your request. Please try again.");
        return;
      }

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setTicketNumber(res.ticketNumber);
      if (onSuccess) {
        onSuccess(res.ticketNumber);
      }
    });
  };

  const activeMeta = TICKET_CATEGORIES[category] ?? TICKET_CATEGORIES.general_query;
  const computedTitle = modalTitle ?? (activeMeta.isReport ? "Report a problem" : activeMeta.isDispute ? "Report a problem with an order" : "New ticket");

  return (
    <>
      {triggerVariant === "compact" ? (
        <button
          type="button"
          onClick={handleOpen}
          className={
            triggerClassName ??
            "inline-flex min-h-11 items-center gap-1.5 rounded-ui-control text-ui-caption font-semibold text-muted transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          }
        >
          {triggerIcon ?? <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />}
          {triggerText}
        </button>
      ) : triggerVariant === "link" ? (
        <button
          type="button"
          onClick={handleOpen}
          className={
            triggerClassName ??
            actionClass("daily", "quiet", undefined, "sm")
          }
        >
          {triggerIcon ?? <LifeBuoy className="h-4 w-4" aria-hidden="true" />}
          {triggerText}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleOpen}
          className={
            triggerClassName ??
            actionClass("daily", "secondary", undefined, "sm")
          }
        >
          {triggerIcon ?? <LifeBuoy className="h-4 w-4 text-accent" aria-hidden="true" />}
          {triggerText}
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
        >
          <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-ui-sheet bg-surface px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 shadow-ui-float sm:rounded-ui-sheet sm:pb-4">
            <button
              ref={closeRef}
              type="button"
              onClick={handleClose}
              className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              aria-label="Close"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            {ticketNumber ? (
              <div className="flex flex-col items-center px-2 py-6 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-leaf text-good" aria-hidden="true">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <h2 id={titleId} className="mt-4 text-ui-title text-ink">
                  Ticket sent
                </h2>
                <p className="mt-1 text-ui-body text-muted">
                  Reference <span className="font-semibold tabular-nums text-ink">{ticketNumber}</span>
                </p>
                <p className="mt-2 max-w-[34ch] text-ui-body text-muted">
                  We review every ticket and reply on the Help screen. If your account has an email, a copy is on its way.
                </p>
                <div className="mt-6 flex w-full flex-col gap-3">
                  <AppButton
                    block
                    onClick={() => {
                      handleClose();
                      router.push("/app/tickets");
                    }}
                  >
                    See my tickets
                  </AppButton>
                  <AppButton variant="secondary" block onClick={handleClose}>
                    Done
                  </AppButton>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="pr-10">
                  <h2 id={titleId} className="text-ui-title text-ink">
                    {computedTitle}
                  </h2>
                  <p className="mt-0.5 text-ui-caption text-muted">Tell us what happened. We read every ticket.</p>
                </div>

                {(vendorName || orderId || bookingId || subscriptionId || reviewId) && (
                  <p className="flex flex-wrap gap-x-2 gap-y-1 rounded-ui-control bg-sunken px-3 py-2 text-ui-caption text-ink">
                    {vendorName && <span className="font-semibold">{vendorName}</span>}
                    {orderId && <span className="tabular-nums text-muted">Order {orderId.slice(0, 8)}</span>}
                    {bookingId && <span className="tabular-nums text-muted">Session {bookingId.slice(0, 8)}</span>}
                    {subscriptionId && <span className="text-muted">Plan</span>}
                    {reviewId && <span className="text-muted">Review</span>}
                  </p>
                )}

                <AppField label="Topic" htmlFor="ticket-category" hint={activeMeta.description}>
                  <select
                    id="ticket-category"
                    value={category}
                    disabled={lockCategory || pending}
                    onChange={(e) => setCategory(e.target.value as TicketCategory)}
                    aria-describedby="ticket-category-hint"
                    className={inputClass("daily", "appearance-auto")}
                  >
                    {Object.entries(TICKET_CATEGORIES).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </AppField>

                <AppField label="Subject" htmlFor="ticket-subject">
                  <input
                    id="ticket-subject"
                    type="text"
                    required
                    maxLength={120}
                    disabled={pending}
                    placeholder="e.g. Missing container or late order"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    aria-invalid={error != null && subject.trim().length < 3 ? true : undefined}
                    className={inputClass()}
                  />
                </AppField>

                <AppField label="What happened" htmlFor="ticket-desc" hint={`${description.length} of 2000 characters`}>
                  <textarea
                    id="ticket-desc"
                    required
                    rows={4}
                    maxLength={2000}
                    disabled={pending}
                    placeholder="When it happened, what you expected and what you got"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    aria-describedby="ticket-desc-hint"
                    aria-invalid={error != null && description.trim().length < 10 ? true : undefined}
                    className={inputClass("daily", "min-h-28 resize-y")}
                  />
                </AppField>

                {error && (
                  <p role="alert" className="flex items-start gap-2 rounded-ui-control bg-bad/10 p-3 text-ui-caption font-semibold text-bad">
                    <AlertCircle className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </p>
                )}

                <div className="flex flex-col gap-3 pt-1">
                  <AppButton type="submit" block pending={pending}>
                    {pending ? "Sending…" : "Send ticket"}
                  </AppButton>
                  <AppButton variant="quiet" block disabled={pending} onClick={handleClose}>
                    Cancel
                  </AppButton>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
