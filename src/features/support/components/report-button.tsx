"use client";

import { Flag, ShieldAlert } from "lucide-react";
import { RaiseTicketModal } from "./raise-ticket-modal";

export function ReportReviewButton({
  reviewId,
  vendorId,
  vendorName,
}: {
  reviewId: string;
  vendorId?: string | null;
  vendorName?: string | null;
}) {
  return (
    <RaiseTicketModal
      defaultCategory="report_review"
      lockCategory={true}
      reviewId={reviewId}
      vendorId={vendorId}
      vendorName={vendorName}
      modalTitle="Report this review"
      triggerVariant="compact"
      triggerText="Report"
      triggerIcon={<Flag className="h-3.5 w-3.5" aria-hidden="true" />}
      triggerClassName="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-ui-control px-2 text-ui-caption font-medium text-muted transition-colors duration-150 hover:text-bad focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    />
  );
}

export function ReportStoreButton({
  vendorId,
  vendorName,
}: {
  vendorId: string;
  vendorName: string;
}) {
  return (
    <RaiseTicketModal
      defaultCategory="report_store"
      lockCategory={true}
      vendorId={vendorId}
      vendorName={vendorName}
      modalTitle={`Report ${vendorName}`}
      triggerVariant="compact"
      triggerText="Report store"
      triggerIcon={<Flag className="h-3.5 w-3.5" aria-hidden="true" />}
      triggerClassName="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-ui-control px-2 text-ui-caption font-medium text-muted transition-colors duration-150 hover:text-bad focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    />
  );
}

export function RaiseDisputeButton({
  orderId,
  vendorId,
  vendorName,
  label = "Report a problem",
  variant = "button",
  className,
}: {
  orderId: string;
  vendorId?: string | null;
  vendorName?: string | null;
  label?: string;
  variant?: "button" | "link" | "compact";
  className?: string;
}) {
  return (
    <RaiseTicketModal
      defaultCategory="order_dispute"
      orderId={orderId}
      vendorId={vendorId}
      vendorName={vendorName}
      modalTitle="Report a problem with this order"
      triggerVariant={variant}
      triggerText={label}
      triggerClassName={className}
      triggerIcon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
    />
  );
}
