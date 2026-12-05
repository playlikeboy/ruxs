"use client";

import Link from "next/link";
import { formatINR } from "@/core/money";
import { MODE_LABEL, formatSlotTime } from "@/core/booking";
import { dayLabelIST, todayIST } from "@/core/time";
import { BookingStatus, PAYMENT_LABEL } from "./booking-status";
import { AdminExportCsvLink } from "@/features/admin/components/export-button";

interface AdminBookingItem {
  booking: {
    id: string;
    number: string;
    mode: string;
    status: string;
    startsAt: Date;
    pricePaise: number;
    paymentMode: string;
    paymentStatus: string;
  };
  vendorName: string;
  vendorSlug: string;
  customerName: string;
  serviceName: string | null;
}

export function AdminBookingsList({ rows }: { rows: AdminBookingItem[] }) {

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <AdminExportCsvLink resource="bookings" />
      </div>

      <ul className="space-y-2 md:hidden">
        {rows.map(({ booking: b, vendorName, vendorSlug, customerName, serviceName }) => (
          <li key={b.id} className="space-y-2 rounded-card border border-line bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/merchant-panel/${vendorSlug}/bookings`} className="block truncate text-sm font-semibold text-ink hover:underline">
                  {vendorName}
                </Link>
                <p className="truncate text-sm text-muted">for {customerName}</p>
              </div>
              <BookingStatus status={b.status} />
            </div>
            <p className="text-sm text-muted">
              {serviceName ?? "Session"} · {MODE_LABEL[b.mode] ?? b.mode}
            </p>
            <div className="flex items-center justify-between gap-3 border-t border-line/60 pt-2 text-xs text-muted">
              <span className="min-w-0 truncate">
                <Link href={`/admin/bookings/${b.id}`} className="font-mono font-semibold text-accent underline">
                  {b.number}
                </Link>{" "}
                · {dayLabelIST(todayIST(new Date(b.startsAt)))}, {formatSlotTime(new Date(b.startsAt))}
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{formatINR(b.pricePaise)}</span>
            </div>
            <p className="text-xs text-muted">
              {b.paymentMode === "online" ? "Online" : "Pay at session"} · {PAYMENT_LABEL[b.paymentStatus] ?? b.paymentStatus}
            </p>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-card border border-line bg-surface md:block">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-line bg-bg text-xs font-semibold text-muted">
            <tr>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Booking</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Provider and household</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Service</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Session</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Payment</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Fee</th>
              <th scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ booking: b, vendorName, vendorSlug, customerName, serviceName }) => (
              <tr key={b.id} className="transition-colors hover:bg-bg/60">
                <td className="whitespace-nowrap px-4 py-3 align-top">
                  <Link href={`/admin/bookings/${b.id}`} className="font-mono text-[13px] font-semibold text-accent hover:underline">
                    {b.number}
                  </Link>
                </td>
                <td className="max-w-[220px] px-4 py-3 align-top">
                  <Link href={`/merchant-panel/${vendorSlug}/bookings`} className="block truncate font-medium text-ink hover:underline">
                    {vendorName}
                  </Link>
                  <p className="truncate text-xs text-muted">for {customerName}</p>
                </td>
                <td className="max-w-[220px] px-4 py-3 align-top text-muted">
                  <p className="truncate">{serviceName ?? "Session"}</p>
                  <p className="text-xs">{MODE_LABEL[b.mode] ?? b.mode}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-muted">
                  {dayLabelIST(todayIST(new Date(b.startsAt)))}, {formatSlotTime(new Date(b.startsAt))}
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-muted">
                  {b.paymentMode === "online" ? "Online" : "Pay at session"} · {PAYMENT_LABEL[b.paymentStatus] ?? b.paymentStatus}
                </td>
                <td className="px-4 py-3 text-right align-top font-semibold tabular-nums text-ink">{formatINR(b.pricePaise)}</td>
                <td className="px-4 py-3 align-top">
                  <BookingStatus status={b.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
