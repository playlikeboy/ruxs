"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CalendarDays, History, Star, Tent } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { canGuardianCancel, guardianStatusLabel, isReviewEligible } from "@/core/kids/booking-status";
import { formatINR } from "@/core/money";
import { todayIST } from "@/core/time";
import { cancelKidsBookingAction, cancelWorkshopEnrollmentAction, submitKidsReviewAction } from "../actions";
import { ListGroup } from "@/components/app-ui/list-row";
import { LinkTabs } from "@/components/app-ui/link-tabs";
import { Section } from "@/components/app-ui/section";
import { Pill } from "@/components/app-ui/pill";
import { Notice } from "@/components/app-ui/notice";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { AppButton, AppButtonLink } from "@/components/app-ui/button";
import { AppField, inputClass } from "@/components/app-ui/field";
import { classStatusTone, dayHeading, formatDateRange, istDateKey, kidsTimeFmt, seatStatusLabel, seatStatusTone } from "./booking-display";

interface BookingRow {
  booking: {
    id: string;
    number: string;
    startsAt: Date;
    endsAt: Date;
    deliveryMode: string;
    address: string | null;
    priceSnapshotPaise: number;
    materialFeeSnapshotPaise: number;
    bookingStatus: string;
    paymentStatus: string;
  };
  service: {
    id: string;
    title: string;
  } | null;
  child: {
    id: string;
    displayName: string;
    schoolClass: string | null;
  };
  vendor: {
    id: string;
    name: string;
    slug: string;
  };
}

interface EnrollmentRow {
  enrollment: {
    id: string;
    status: string;
    attendance?: string | null;
    priceSnapshotPaise: number;
    createdAt: Date;
  };
  workshop: {
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    venueOrMode: string;
  };
  child: {
    id: string;
    displayName: string;
    schoolClass: string | null;
  };
  vendor: {
    id: string;
    name: string;
    slug: string;
  };
}

/** One row of the list, class or workshop seat, with its day for grouping. */
type Entry =
  | { kind: "class"; key: string; day: string; sort: number; row: BookingRow; startDate: Date }
  | { kind: "seat"; key: string; day: string; sort: number; row: EnrollmentRow };

export type BookingsView = "upcoming" | "past";

/**
 * The household's kids bookings: Upcoming | Past tabs (links), then rows grouped
 * under day headings. Each row says its status in a Pill on the sub line and
 * carries at most one secondary action (Cancel, Withdraw, Review).
 */
export function BookingsManager({ initialBookings, initialEnrollments, view }: { initialBookings: BookingRow[]; initialEnrollments: EnrollmentRow[]; view: BookingsView }) {
  const router = useRouter();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reviewingBooking, setReviewingBooking] = useState<BookingRow | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const today = todayIST();

  // The native dialog gives focus trapping, Escape to close and an inert background.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (reviewingBooking && !dialog.open) dialog.showModal();
    if (!reviewingBooking && dialog.open) dialog.close();
  }, [reviewingBooking]);

  const openReview = (row: BookingRow) => {
    setRating(5);
    setReviewText("");
    setReviewError(null);
    setReviewingBooking(row);
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!confirm("Cancel this booking?")) return;
    setActionError(null);
    setCancellingId(bookingId);

    const res = await cancelKidsBookingAction({
      bookingId,
      reason: "Guardian requested cancellation via app",
    });

    setCancellingId(null);
    if (!res.ok) {
      setActionError(res.error);
    } else {
      router.refresh();
    }
  };

  const handleCancelEnrollment = async (enrollmentId: string) => {
    if (!confirm("Cancel this workshop seat?")) return;
    setActionError(null);
    setCancellingId(enrollmentId);

    const res = await cancelWorkshopEnrollmentAction({
      enrollmentId,
      reason: "Guardian requested cancellation via app",
    });

    setCancellingId(null);
    if (!res.ok) {
      setActionError(res.error);
    } else {
      router.refresh();
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingBooking) return;
    setIsSubmitting(true);
    setReviewError(null);

    const res = await submitKidsReviewAction({
      vendorId: reviewingBooking.vendor.id,
      bookingId: reviewingBooking.booking.id,
      rating,
      reviewText: reviewText.trim() || undefined,
    });

    setIsSubmitting(false);
    if (!res.ok) {
      setReviewError(res.error);
    } else {
      setReviewingBooking(null);
      toast.success("Thanks for your review. It helps other parents.");
      router.refresh();
    }
  };

  const now = new Date();
  const upcoming: Entry[] = [];
  const past: Entry[] = [];
  for (const row of initialBookings) {
    const startDate = new Date(row.booking.startsAt);
    const entry: Entry = { kind: "class", key: row.booking.id, day: istDateKey(startDate), sort: startDate.getTime(), row, startDate };
    (startDate > now && row.booking.bookingStatus !== "cancelled" ? upcoming : past).push(entry);
  }
  for (const row of initialEnrollments) {
    const entry: Entry = { kind: "seat", key: row.enrollment.id, day: row.workshop.startDate, sort: new Date(`${row.workshop.startDate}T00:00:00+05:30`).getTime(), row };
    (row.workshop.endDate >= today && row.enrollment.status !== "cancelled" ? upcoming : past).push(entry);
  }
  upcoming.sort((a, b) => a.sort - b.sort);
  past.sort((a, b) => b.sort - a.sort);

  const list = view === "upcoming" ? upcoming : past;
  const groups: { day: string; items: Entry[] }[] = [];
  for (const e of list) {
    const last = groups[groups.length - 1];
    if (last && last.day === e.day) last.items.push(e);
    else groups.push({ day: e.day, items: [e] });
  }

  const tabs = (
    <LinkTabs
      tone="kids"
      label="Bookings"
      active={view}
      items={[
        { key: "upcoming", label: "Upcoming", href: "/app/kids/bookings", count: upcoming.length },
        { key: "past", label: "Past", href: "/app/kids/bookings?view=past", count: past.length },
      ]}
    />
  );

  const rowShell = "flex min-h-14 items-start gap-3 px-4 py-3";
  const iconWell = "flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-kids-sunken text-kids-ink";

  const classItem = (row: BookingRow, startDate: Date) => {
    const { booking, service, child, vendor } = row;
    const canReview = isReviewEligible(booking.bookingStatus);
    const canCancel = canGuardianCancel(booking.bookingStatus, startDate);
    const total = booking.priceSnapshotPaise + (booking.materialFeeSnapshotPaise || 0);
    const busy = cancellingId === booking.id;
    return (
      <li key={booking.id} className={rowShell}>
        <span className={iconWell} aria-hidden="true">
          <CalendarDays className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-ui-body font-semibold text-kids-ink">
            <Link href={`/app/kids/bookings/${booking.id}`} className="rounded-sm underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              {service?.title ?? "Class session"}
            </Link>
          </h3>
          <p className="mt-1 flex min-w-0 items-center gap-2">
            <span className="shrink-0">
              <Pill tone={classStatusTone(booking.bookingStatus, startDate)}>{guardianStatusLabel(booking.bookingStatus, startDate)}</Pill>
            </span>
            <span className="min-w-0 truncate text-ui-caption tabular-nums text-kids-muted">
              {child.displayName} · {kidsTimeFmt.format(startDate)}
            </span>
          </p>
          <p className="flex min-w-0 gap-1 text-ui-caption tabular-nums text-kids-muted">
            <span className="min-w-0 truncate">{vendor.name}</span>
            <span className="shrink-0">· {formatINR(total)} {booking.paymentStatus === "refund_due" ? "refund on its way" : booking.paymentStatus === "refunded" ? "refunded" : booking.paymentStatus === "paid" ? "paid" : "at the class"}</span>
            <span className="sr-only">, ref {booking.number}</span>
          </p>
          {(canReview || canCancel) && (
            <div className="mt-2">
              {canReview ? (
                <AppButton tone="kids" variant="secondary" size="sm" icon={Star} onClick={() => openReview(row)}>
                  Leave a review
                </AppButton>
              ) : (
                <AppButton tone="kids" variant="danger" size="sm" pending={busy} onClick={() => handleCancelBooking(booking.id)}>
                  {busy ? "Cancelling…" : booking.bookingStatus === "held" ? "Withdraw request" : "Cancel booking"}
                </AppButton>
              )}
            </div>
          )}
        </div>
      </li>
    );
  };

  const seatItem = (row: EnrollmentRow) => {
    const { enrollment, workshop, child, vendor } = row;
    const canCancel = enrollment.status === "confirmed" && workshop.startDate > today;
    const busy = cancellingId === enrollment.id;
    return (
      <li key={enrollment.id} className={rowShell}>
        <span className={iconWell} aria-hidden="true">
          <Tent className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-ui-body font-semibold text-kids-ink">
            <Link href={`/app/kids/bookings/seat/${enrollment.id}`} className="rounded-sm underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              {workshop.title}
            </Link>
          </h3>
          <p className="mt-1 flex min-w-0 items-center gap-2">
            <span className="shrink-0">
              <Pill tone={enrollment.attendance === "absent" ? "bad" : seatStatusTone(enrollment.status)}>
                {enrollment.status === "confirmed" && enrollment.attendance ? (enrollment.attendance === "attended" ? "Attended" : "Missed") : seatStatusLabel(enrollment.status)}
              </Pill>
            </span>
            <span className="min-w-0 truncate text-ui-caption tabular-nums text-kids-muted">
              {child.displayName} · {formatDateRange(workshop.startDate, workshop.endDate)}
            </span>
          </p>
          <p className="flex min-w-0 gap-1 text-ui-caption tabular-nums text-kids-muted">
            <span className="min-w-0 truncate">{vendor.name}</span>
            <span className="shrink-0">· {formatINR(enrollment.priceSnapshotPaise)} at the venue</span>
          </p>
          {canCancel && (
            <div className="mt-2">
              <AppButton tone="kids" variant="danger" size="sm" pending={busy} onClick={() => handleCancelEnrollment(enrollment.id)}>
                {busy ? "Cancelling…" : "Cancel seat"}
              </AppButton>
            </div>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      {tabs}

      {actionError && (
        <Notice kind="bad" title="That didn't work">
          {actionError}
        </Notice>
      )}

      {list.length === 0 ? (
        view === "upcoming" ? (
          <AppEmptyState
            tone="kids"
            framed
            icon={CalendarClock}
            title="No upcoming bookings"
            body="Find a class and request a time that suits your child."
            action={
              <AppButtonLink tone="kids" href="/app/kids/activities">
                Find a class
              </AppButtonLink>
            }
          />
        ) : (
          <AppEmptyState tone="kids" framed icon={History} title="No past bookings" body="Finished and cancelled classes show up here." />
        )
      ) : (
        groups.map((g) => (
          <Section key={g.day} id={`day-${g.day}`} title={dayHeading(g.day, today)} tone="kids">
            <ListGroup tone="kids" label={dayHeading(g.day, today)}>
              {g.items.map((e) => (e.kind === "class" ? classItem(e.row, e.startDate) : seatItem(e.row)))}
            </ListGroup>
          </Section>
        ))
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="kids-review-title"
        onClose={() => setReviewingBooking(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-ui-sheet bg-white p-0 text-kids-ink shadow-ui-float backdrop:bg-black/50"
      >
        {reviewingBooking && (
          <form onSubmit={handleSubmitReview} className="space-y-4 p-5">
            <div>
              <h2 id="kids-review-title" className="font-kids text-ui-title font-semibold">
                Review this session
              </h2>
              <p className="mt-0.5 text-ui-caption text-kids-muted">
                {reviewingBooking.service?.title ?? "Class session"} with {reviewingBooking.vendor.name}
              </p>
            </div>

            <fieldset>
              <legend className="text-ui-body font-semibold">Rating</legend>
              <div className="mt-1 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    aria-pressed={s === rating}
                    aria-label={`${s} ${s === 1 ? "star" : "stars"}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 hover:bg-kids-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink"
                  >
                    <Star className={cn("h-6 w-6", s <= rating ? "fill-current text-warn" : "text-kids-ink/25")} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>

            <AppField tone="kids" label="Comments" optional htmlFor="kids-review-text">
              <textarea
                id="kids-review-text"
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                maxLength={1000}
                placeholder="How did your child find the session?"
                className={inputClass("kids")}
                rows={3}
              />
            </AppField>

            {reviewError && (
              <Notice kind="bad" title="Couldn't post the review">
                {reviewError}
              </Notice>
            )}

            <div className="grid grid-cols-2 gap-2">
              <AppButton tone="kids" variant="secondary" onClick={() => setReviewingBooking(null)}>
                Cancel
              </AppButton>
              <AppButton tone="kids" type="submit" pending={isSubmitting}>
                {isSubmitting ? "Posting…" : "Post review"}
              </AppButton>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
