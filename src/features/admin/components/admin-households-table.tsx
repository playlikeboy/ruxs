"use client";

import Link from "next/link";
import { AdminExportCsvLink } from "./export-button";

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

interface HouseholdRow {
  userId: string;
  name: string;
  phone: string;
  email: string | null;
  society: string;
  flat: string;
  area: string;
  city: string;
  orders: number;
  stores: number;
  createdAt: Date;
}

export function AdminHouseholdsTable({ people }: { people: HouseholdRow[] }) {

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <AdminExportCsvLink resource="households" />
      </div>

      <ul className="space-y-2 md:hidden">
        {people.map((p) => (
          <li key={p.userId}>
            <Link
              href={`/admin/households/${p.userId}`}
              className="block rounded-card border border-line bg-surface p-4 text-sm transition hover:border-ink/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 truncate font-semibold text-ink">{p.name}</p>
                <span className="shrink-0 text-xs text-muted">{dateFmt.format(new Date(p.createdAt))}</span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {p.flat}, {p.society} · {p.area}, {p.city}
              </p>
              <p className="mt-2 flex items-center justify-between gap-3 border-t border-line/60 pt-2 text-xs">
                <span className="tabular-nums text-ink">{p.phone}</span>
                <span className="text-muted">
                  {p.stores} {p.stores === 1 ? "store" : "stores"} · {p.orders} {p.orders === 1 ? "order" : "orders"}
                </span>
              </p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-card border border-line bg-surface md:block">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-line bg-bg text-xs font-semibold text-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-semibold">Name</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Contact</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Address</th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">Stores</th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">Orders</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {people.map((p) => (
              <tr key={p.userId} className="transition-colors hover:bg-bg/60">
                <td className="px-4 py-3 align-top">
                  <Link href={`/admin/households/${p.userId}`} className="font-medium text-accent hover:underline">
                    {p.name}
                  </Link>
                </td>
                <td className="px-4 py-3 align-top text-muted">
                  <span className="tabular-nums text-ink">{p.phone}</span>
                  {p.email && <span className="block break-all text-xs">{p.email}</span>}
                </td>
                <td className="px-4 py-3 align-top text-muted">
                  {p.flat}, {p.society}
                  <span className="block text-xs">
                    {p.area}, {p.city}
                  </span>
                </td>
                <td className="px-4 py-3 text-right align-top tabular-nums text-ink">{p.stores}</td>
                <td className="px-4 py-3 text-right align-top tabular-nums text-ink">{p.orders}</td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-muted">{dateFmt.format(new Date(p.createdAt))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
