"use client";

import { AdminExportCsvLink } from "@/features/admin/components/export-button";

/**
 * Payouts page exports. Both files are made on the server (/admin/export/…):
 * every store's balance, and every withdrawal request ever made, not only the
 * latest ones on screen. The props are only used to label the balances link.
 */
export function AdminPayoutsExport({ balances }: { balances: readonly unknown[]; requests?: readonly unknown[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AdminExportCsvLink resource="payout-balances" label="Export balances" count={balances.length} filters={{}} />
      <AdminExportCsvLink resource="payout-requests" label="Export requests" filters={{}} />
    </div>
  );
}
