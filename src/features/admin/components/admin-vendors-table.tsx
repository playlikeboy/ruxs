"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  MoreVertical,
  Pencil,
  Power,
  PowerOff,
  ShoppingBag,
  Square,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppIcon } from "@/components/ui/app-icon";
import { buttonClass } from "@/components/ui/button";
import { VENDOR_TYPE_INFO, canUseModule, toVendorType } from "@/core/vendor-types";
import {
  adminBulkDeleteVendors,
  adminBulkSetVendorStatus,
  adminDeleteVendor,
  adminGenerateCredentials,
  adminSetVendorStatus,
  adminToggleAcceptingOrders,
} from "@/features/admin/actions";
import { AdminDialog } from "./admin-dialog";
import { CredentialsView } from "./credentials-panel";
import { Input, inputClass } from "@/components/ui/field";
import { AdminExportCsvLink } from "./export-button";
import { APP_URL } from "@/lib/app-url";


interface VendorRow {
  vendor: {
    id: string;
    name: string;
    slug: string;
    phone: string;
    city: string;
    area: string;
    status: string;
    businessType: string;
    vendorType: string;
    categoryId: string | null;
    loginId: string | null;
    acceptingOrders?: boolean;
    createdAt: Date;
  };
  products: number;
  customers: number;
}

const SOLID_BAD =
  "inline-flex min-h-11 select-none items-center justify-center gap-1.5 rounded-control bg-bad px-4 text-sm font-semibold text-white transition hover:bg-bad/90 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const DEFAULT_STATUS_CONFIG = {
  label: "Pending review",
  badge: "border-warn/20 bg-warn/10 text-warn",
  dot: "bg-warn",
};

const STATUS_CONFIG: Record<
  string,
  { label: string; badge: string; dot: string }
> = {
  active: {
    label: "Active",
    badge: "border-good/20 bg-good/10 text-good",
    dot: "bg-good",
  },
  pending: DEFAULT_STATUS_CONFIG,
  suspended: {
    label: "Suspended",
    badge: "border-bad/20 bg-bad/10 text-bad",
    dot: "bg-bad",
  },
};

/** Kids providers have their own public page; every other store uses /app/store. */
function storefrontPath(vendor: { slug: string; vendorType: string; businessType: string }) {
  return canUseModule(toVendorType(vendor.vendorType, vendor.businessType), "kids") ? `/app/kids/providers/${vendor.slug}` : `/app/store/${vendor.slug}`;
}

export function AdminVendorsTable({ rows }: { rows: VendorRow[] }) {
  const router = useRouter();
  const [rawSelectedIds, setSelectedIds] = useState<string[]>([]);
  // Only stores on the page shown: a selection made on another page or filter must never be acted on unseen.
  const selectedIds = rawSelectedIds.filter((id) => rows.some((r) => r.vendor.id === id));
  // Suspending (one store or the selection) asks for a reason; deleting asks for typed confirmation.
  const [suspendTarget, setSuspendTarget] = useState<{ ids: string[]; label: string } | null>(null);
  const [reason, setReason] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VendorRow["vendor"] | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [credentialsModal, setCredentialsModal] = useState<{
    vendorName: string;
    loginId: string;
    password: string;
    loginUrl: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const closeConfirm = () => {
    setSuspendTarget(null);
    setDeleteTarget(null);
    setBulkDeleteConfirmOpen(false);
    setReason("");
    setConfirmText("");
    setDialogError(null);
  };

  const [isPending, startTransition] = useTransition();

  const allSelected = rows.length > 0 && selectedIds.length === rows.length;

  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(rows.map((r) => r.vendor.id));
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const copyToClipboard = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`${label} copied to clipboard`);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  // --- Handlers ---
  const handleToggleStatus = (vendorId: string, currentStatus: string) => {
    const nextStatus = currentStatus === "active" ? "suspended" : "active";
    if (nextStatus === "suspended") {
      setSuspendTarget({ ids: [vendorId], label: rows.find((r) => r.vendor.id === vendorId)?.vendor.name ?? "this store" });
      return;
    }
    startTransition(async () => {
      const res = await adminSetVendorStatus({ vendorId, status: nextStatus });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(currentStatus === "pending" ? "Store approved" : "Store reactivated");
        router.refresh();
      }
    });
  };

  const handleToggleOrders = (vendorId: string, current: boolean) => {
    startTransition(async () => {
      const res = await adminToggleAcceptingOrders({
        vendorId,
        acceptingOrders: !current,
      });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.acceptingOrders ? "Store now accepting orders" : "Store paused for orders");
        router.refresh();
      }
    });
  };

  const handleGenerateCredentials = (vendorId: string, vendorName: string, hasLogin: boolean) => {
    if (hasLogin && !window.confirm(`Replace the password for ${vendorName}? The owner's old password stops working.`)) return;
    startTransition(async () => {
      const res = await adminGenerateCredentials({ vendorId });
      if (!res.ok) toast.error(res.error);
      else {
        setCredentialsModal({
          vendorName,
          loginId: res.credentials.loginId,
          password: res.credentials.password,
          loginUrl: res.credentials.loginUrl,
        });
        toast.success("Fresh credentials issued");
      }
    });
  };

  const handleDeleteVendor = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await adminDeleteVendor({ vendorId: target.id, confirmName: confirmText });
      if (!res.ok) {
        if ("protectedByLedger" in res && res.protectedByLedger) {
          toast.warning("Store suspended instead", {
            description: res.error,
            duration: 8000,
          });
          closeConfirm();
          router.refresh();
        } else {
          setDialogError(res.error || "Failed to delete store");
        }
      } else {
        toast.success(res.message || `Store "${target.name}" deleted.`);
        closeConfirm();
        setSelectedIds((prev) => prev.filter((id) => id !== target.id));
        router.refresh();
      }
    });
  };

  const handleBulkStatus = (status: "active" | "suspended") => {
    if (selectedIds.length === 0) return;
    const n = selectedIds.length;
    if (status === "suspended") {
      setSuspendTarget({ ids: selectedIds, label: `${n} ${n === 1 ? "store" : "stores"}` });
      return;
    }
    startTransition(async () => {
      const res = await adminBulkSetVendorStatus({ vendorIds: selectedIds, status });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(res.count === 0 ? "Those stores were already active" : `Activated ${res.count} ${res.count === 1 ? "store" : "stores"}`);
        setSelectedIds([]);
        router.refresh();
      }
    });
  };

  const handleSuspend = () => {
    if (!suspendTarget) return;
    if (reason.trim().length < 3) {
      setDialogError("Give a reason (at least 3 characters)");
      return;
    }
    const target = suspendTarget;
    setDialogError(null);
    startTransition(async () => {
      const res =
        target.ids.length === 1
          ? await adminSetVendorStatus({ vendorId: target.ids[0], status: "suspended", reason: reason.trim() })
          : await adminBulkSetVendorStatus({ vendorIds: target.ids, status: "suspended", reason: reason.trim() });
      if (!res.ok) setDialogError(res.error);
      else {
        toast.success(target.ids.length === 1 ? "Store suspended" : `Suspended ${"count" in res ? res.count : target.ids.length} stores`);
        if (target.ids.length > 1) setSelectedIds([]);
        closeConfirm();
        router.refresh();
      }
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    startTransition(async () => {
      const res = await adminBulkDeleteVendors({ vendorIds: selectedIds, confirm: confirmText.trim() });
      if (!res.ok) setDialogError(res.error);
      else {
        const parts = [];
        if (res.deletedCount > 0) parts.push(`${res.deletedCount} permanently deleted`);
        if (res.suspendedCount > 0) parts.push(`${res.suspendedCount} suspended instead (they have order or money history)`);
        toast.success(parts.length ? parts.join(", ") : "No stores changed");
        closeConfirm();
        setSelectedIds([]);
        router.refresh();
      }
    });
  };


  return (
    <div className="space-y-3">
      {/* Table Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="font-medium text-ink">{rows.length}</span> stores listed
          {selectedIds.length > 0 && (
            <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">
              {selectedIds.length} selected
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <AdminExportCsvLink resource="vendors" />
        </div>
      </div>

      {/* Bulk Action Sticky Bar */}
      {selectedIds.length > 0 && (
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-ink px-4 py-3 text-white shadow-md">
          <div className="flex items-center gap-2 text-xs font-medium">
            <CheckSquare className="h-4 w-4" />
            <span>
              <strong className="text-white">{selectedIds.length}</strong> stores selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleBulkStatus("active")}
              className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-white/10 px-3 text-xs font-semibold transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
            >
              <Power className="h-3.5 w-3.5" /> Activate
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleBulkStatus("suspended")}
              className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-white/10 px-3 text-xs font-semibold transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
            >
              <PowerOff className="h-3.5 w-3.5" /> Suspend
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setBulkDeleteConfirmOpen(true)}
              className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-bad px-3 text-xs font-semibold text-white transition hover:bg-bad/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-11 rounded-[10px] px-2 text-xs text-white/80 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Deselect
            </button>
          </div>
        </div>
      )}

      {/* Mobile Card List */}
      <ul className="space-y-3 md:hidden">
        {rows.map(({ vendor, products, customers }) => {
          const typeInfo = VENDOR_TYPE_INFO[toVendorType(vendor.vendorType, vendor.businessType)];
          const statusCfg = STATUS_CONFIG[vendor.status] ?? DEFAULT_STATUS_CONFIG;
          const isSelected = selectedIds.includes(vendor.id);

          return (
            <li
              key={vendor.id}
              className={
                "relative rounded-[16px] border bg-surface p-4 shadow-2xs transition " +
                (isSelected ? "border-ink bg-ink/5" : "border-line")
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleSelectOne(vendor.id)}
                    aria-label={`Select ${vendor.name}`}
                    aria-pressed={isSelected}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    {isSelected ? (
                      <CheckSquare className="h-5 w-5 text-accent" />
                    ) : (
                      <Square className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <Link
                      href={`/admin/vendors/${vendor.id}`}
                      className="truncate font-bold text-sm text-ink hover:underline"
                    >
                      {vendor.name}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      {typeInfo.label} · {vendor.area}, {vendor.city}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize " +
                      statusCfg.badge
                    }
                  >
                    <span className={"h-1.5 w-1.5 rounded-full " + statusCfg.dot} />
                    {statusCfg.label}
                  </span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-[10px] bg-bg p-2.5 text-xs">
                <div>
                  <span className="text-muted">Catalog items:</span>{" "}
                  <strong className="font-mono text-ink">{products}</strong>
                </div>
                <div>
                  <span className="text-muted">Customers:</span>{" "}
                  <strong className="font-mono text-ink">{customers}</strong>
                </div>
                <div className="col-span-2 flex items-center justify-between text-[11px]">
                  <span className="text-muted">Login ID:</span>
                  <span className="font-mono text-ink font-semibold">{vendor.loginId ?? "not set"}</span>
                </div>
              </div>

              {/* Mobile Quick Action Buttons */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5 text-xs">
                <Link
                  href={`/admin/vendors/${vendor.id}`}
                  className="flex min-h-11 items-center gap-1 rounded-[10px] border border-line bg-surface px-2.5 font-semibold text-ink hover:bg-bg"
                >
                  Open
                </Link>
                <Link
                  href={storefrontPath(vendor)}
                  target="_blank"
                  className="flex min-h-11 items-center gap-1 rounded-[10px] border border-line bg-surface px-2.5 text-muted hover:text-ink hover:bg-bg"
                >
                  <Store className="h-3 w-3" /> Store <ExternalLink className="h-2.5 w-2.5" />
                </Link>
                <Link
                  href={`/merchant-panel/${vendor.slug}/today`}
                  target="_blank"
                  className="flex min-h-11 items-center gap-1 rounded-[10px] border border-line bg-surface px-2.5 text-muted hover:text-ink hover:bg-bg"
                >
                  Panel <ExternalLink className="h-2.5 w-2.5" />
                </Link>

                <button
                  type="button"
                  onClick={() => handleToggleStatus(vendor.id, vendor.status)}
                  className="flex min-h-11 items-center gap-1 rounded-[10px] border border-line bg-surface px-2.5 text-muted hover:text-ink"
                >
                  {vendor.status === "active" ? (
                    <>
                      <PowerOff className="h-3 w-3 text-bad" /> Suspend
                    </>
                  ) : (
                    <>
                      <Power className="h-3 w-3 text-good" /> {vendor.status === "pending" ? "Approve" : "Reactivate"}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(vendor)}
                  className="ml-auto flex min-h-11 items-center gap-1 rounded-[10px] border border-bad/20 bg-bad/5 px-2.5 font-semibold text-bad transition hover:bg-bad/10"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Desktop High-Density Data Table */}
      <div className="hidden overflow-visible rounded-[16px] border border-line bg-surface md:block shadow-2xs">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line bg-bg text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="w-10 px-4 py-3 text-center">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  aria-label="Select all stores"
                  aria-pressed={allSelected}
                  className="rounded-[6px] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {allSelected ? (
                    <CheckSquare className="h-4 w-4 text-accent" />
                  ) : (
                    <Square className="h-4 w-4" />
                  )}
                </button>
              </th>
              <th className="px-4 py-3 font-bold text-ink">Store &amp; Location</th>
              <th className="px-3 py-3 font-semibold">Category &amp; Type</th>
              <th className="px-3 py-3 font-semibold">Merchant Access</th>
              <th className="px-3 py-3 text-right font-semibold">Items</th>
              <th className="px-3 py-3 text-right font-semibold">Customers</th>
              <th className="px-3 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ vendor, products, customers }) => {
              const typeInfo = VENDOR_TYPE_INFO[toVendorType(vendor.vendorType, vendor.businessType)];
              const statusCfg = STATUS_CONFIG[vendor.status] ?? DEFAULT_STATUS_CONFIG;
              const isSelected = selectedIds.includes(vendor.id);
              const isMenuOpen = activeMenuId === vendor.id;
              const accepting = vendor.acceptingOrders !== false;
              const storeUrl = `${APP_URL}${storefrontPath(vendor)}`;

              return (
                <tr
                  key={vendor.id}
                  className={
                    "transition-colors hover:bg-bg/50 " +
                    (isSelected ? "bg-accent/5 hover:bg-accent/10" : "")
                  }
                >
                  <td className="px-4 py-3.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSelectOne(vendor.id)}
                      aria-label={`Select ${vendor.name}`}
                      aria-pressed={isSelected}
                      className="rounded-[6px] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-accent" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  </td>

                  {/* Store Name, Slug & Phone */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-bg border border-line text-sm font-bold text-ink">
                        {vendor.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/admin/vendors/${vendor.id}`}
                          className="font-bold text-ink hover:underline truncate block"
                        >
                          {vendor.name}
                        </Link>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                          <span className="font-mono text-[11px] text-muted">{vendor.phone}</span>
                          <span>·</span>
                          <span className="truncate">{vendor.area}, {vendor.city}</span>
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Category & Type */}
                  <td className="px-3 py-3.5 text-xs">
                    <div className="flex items-center gap-1.5">
                      <AppIcon name={vendor.vendorType} className="h-4 w-4 text-muted" />
                      <span className="font-semibold text-ink">{typeInfo.label}</span>
                    </div>
                    <span className="text-[11px] text-muted capitalize">
                      {vendor.businessType}
                    </span>
                  </td>

                  {/* Merchant Access */}
                  <td className="px-3 py-3.5 text-xs">
                    <div className="flex items-center gap-1 whitespace-nowrap font-mono text-[11px]">
                      {vendor.loginId ? (
                        <span className="font-semibold text-ink">{vendor.loginId}</span>
                      ) : (
                        <span className="font-sans font-medium text-warn">No login yet</span>
                      )}
                      {vendor.loginId && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(vendor.loginId!, `login-${vendor.id}`, "Login ID")}
                          className="rounded-[4px] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
                          aria-label={`Copy login ID for ${vendor.name}`}
                          title="Copy login ID"
                        >
                          {copiedKey === `login-${vendor.id}` ? (
                            <Check className="h-3 w-3 text-good" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>

                  {/* Products */}
                  <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-ink font-semibold">
                    {products}
                  </td>

                  {/* Customers */}
                  <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-ink font-semibold">
                    {customers}
                  </td>

                  {/* Status */}
                  <td className="px-3 py-3.5">
                    <span
                      className={
                        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold " +
                        statusCfg.badge
                      }
                    >
                      <span className={"h-1.5 w-1.5 rounded-full " + statusCfg.dot} />
                      {statusCfg.label}
                    </span>
                    {!accepting && <span className="mt-0.5 block text-[11px] text-muted">Orders paused</span>}
                  </td>

                  {/* Actions & More Menu */}
                  <td className="px-4 py-3.5 text-right">
                    <div className="relative inline-flex items-center justify-end gap-1">
                      <Link
                        href={`/admin/vendors/${vendor.id}`}
                        className="flex h-8 items-center rounded-[8px] border border-line bg-surface px-2.5 text-xs font-semibold text-ink transition hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        Open
                      </Link>

                      {/* Dropdown Menu Trigger */}
                      <button
                        type="button"
                        onClick={() =>
                          setActiveMenuId(isMenuOpen ? null : vendor.id)
                        }
                        aria-label={`More options for ${vendor.name}`}
                        aria-expanded={isMenuOpen}
                        aria-controls={isMenuOpen ? `vendor-menu-${vendor.id}` : undefined}
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-line text-muted transition hover:bg-bg hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {/* Menu Popover */}
                      {isMenuOpen && (
                        <>
                          <div
                            aria-hidden="true"
                            className="fixed inset-0 z-40"
                            onClick={() => setActiveMenuId(null)}
                          />
                          <div
                            id={`vendor-menu-${vendor.id}`}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setActiveMenuId(null);
                            }}
                            className="absolute right-0 top-full z-50 mt-1 w-56 rounded-[12px] border border-line bg-surface p-1.5 text-left text-xs shadow-lg"
                          >
                            <Link
                              href={`/admin/vendors/${vendor.id}?tab=edit`}
                              className="flex items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium focus-visible:bg-bg focus-visible:outline-none"
                              onClick={() => setActiveMenuId(null)}
                            >
                              <Pencil className="h-3.5 w-3.5 text-muted" /> Edit details
                            </Link>

                            <Link
                              href={storefrontPath(vendor)}
                              target="_blank"
                              className="flex items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium focus-visible:bg-bg focus-visible:outline-none"
                              onClick={() => setActiveMenuId(null)}
                            >
                              <Store className="h-3.5 w-3.5 text-muted" /> View storefront <ExternalLink className="h-3 w-3 ml-auto text-muted" />
                            </Link>

                            <Link
                              href={`/merchant-panel/${vendor.slug}/today`}
                              target="_blank"
                              className="flex items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium focus-visible:bg-bg focus-visible:outline-none"
                              onClick={() => setActiveMenuId(null)}
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-muted" /> Open merchant panel
                            </Link>

                            <button
                              type="button"
                              onClick={() => {
                                copyToClipboard(storeUrl, `store-${vendor.id}`, "Storefront link");
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium text-left focus-visible:bg-bg focus-visible:outline-none"
                            >
                              <Copy className="h-3.5 w-3.5 text-muted" /> Copy storefront link
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                handleGenerateCredentials(vendor.id, vendor.name, !!vendor.loginId);
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium text-left focus-visible:bg-bg focus-visible:outline-none"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-muted" /> {vendor.loginId ? "Reset password" : "Generate login"}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                handleToggleOrders(vendor.id, accepting);
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium text-left focus-visible:bg-bg focus-visible:outline-none"
                            >
                              <ShoppingBag className="h-3.5 w-3.5 text-muted" />
                              {accepting ? "Pause orders" : "Resume orders"}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                handleToggleStatus(vendor.id, vendor.status);
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-ink hover:bg-bg font-medium text-left focus-visible:bg-bg focus-visible:outline-none"
                            >
                              {vendor.status === "active" ? (
                                <>
                                  <PowerOff className="h-3.5 w-3.5 text-bad" /> Suspend store
                                </>
                              ) : (
                                <>
                                  <Power className="h-3.5 w-3.5 text-good" /> {vendor.status === "pending" ? "Approve store" : "Reactivate store"}
                                </>
                              )}
                            </button>

                            <div className="my-1 border-t border-line" />

                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(vendor);
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left font-semibold text-bad hover:bg-bad/10 focus-visible:bg-bad/10 focus-visible:outline-none"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete store…
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Suspend one store or the selection: a reason is required and logged */}
      <AdminDialog
        open={suspendTarget !== null}
        onClose={closeConfirm}
        busy={isPending}
        icon={<PowerOff className="h-5 w-5" />}
        title={`Suspend ${suspendTarget?.label ?? ""}?`}
        description="Suspended stores disappear from the app and their merchant panels lock. Records stay."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            handleSuspend();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="suspend-reason" className="block text-sm font-medium text-ink">
              Reason <span className="font-normal text-muted">(kept in the activity log)</span>
            </label>
            <textarea id="suspend-reason" autoFocus rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Unpaid dues, complaints, owner asked to close…" className={inputClass + " min-h-24 py-2.5"} />
          </div>
          {dialogError && (
            <p role="alert" className="text-sm font-medium text-bad">
              {dialogError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={isPending} onClick={closeConfirm} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={isPending} className={buttonClass("danger", "md")}>
              {isPending ? "Suspending…" : "Suspend"}
            </button>
          </div>
        </form>
      </AdminDialog>

      {/* Single vendor delete: the store name typed back */}
      <AdminDialog
        open={deleteTarget !== null}
        onClose={closeConfirm}
        busy={isPending}
        icon={<Trash2 className="h-5 w-5" />}
        title={<>Delete &ldquo;{deleteTarget?.name}&rdquo;?</>}
        description="This can't be undone."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (deleteTarget && confirmText.trim().toLowerCase() === deleteTarget.name.trim().toLowerCase()) handleDeleteVendor();
          }}
        >
          <ul className="list-disc space-y-1.5 rounded-[12px] bg-bg py-3 pl-8 pr-3.5 text-sm text-muted">
            <li>A store with no orders, bookings or money history is deleted with its catalogue and login.</li>
            <li>A store with history is suspended and paused instead, so its records stay intact.</li>
          </ul>
          <div className="space-y-1.5">
            <label htmlFor="list-delete-confirm" className="block text-sm font-medium text-ink">
              Type <span className="select-all font-mono font-semibold text-bad">{deleteTarget?.name}</span> to confirm
            </label>
            <Input id="list-delete-confirm" autoComplete="off" autoCapitalize="off" spellCheck={false} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={deleteTarget?.name} />
          </div>
          {dialogError && (
            <p role="alert" className="text-sm font-medium text-bad">
              {dialogError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={isPending} onClick={closeConfirm} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={isPending || !deleteTarget || confirmText.trim().toLowerCase() !== deleteTarget.name.trim().toLowerCase()} className={SOLID_BAD}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-4 w-4" />}
              {isPending ? "Deleting…" : "Delete store"}
            </button>
          </div>
        </form>
      </AdminDialog>

      {/* Bulk delete: the word DELETE typed back */}
      <AdminDialog
        open={bulkDeleteConfirmOpen}
        onClose={closeConfirm}
        busy={isPending}
        icon={<AlertTriangle className="h-5 w-5" />}
        title={`Delete ${selectedIds.length} ${selectedIds.length === 1 ? "store" : "stores"}?`}
        description="This can't be undone for stores that get deleted."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirmText.trim() === "DELETE") handleBulkDelete();
          }}
        >
          <p className="text-sm text-muted">Stores with no orders, bookings or money history are deleted permanently. Stores with history are suspended and paused instead.</p>
          <ul className="max-h-32 list-disc overflow-y-auto rounded-[12px] bg-bg py-2.5 pl-8 pr-3.5 text-sm text-ink">
            {rows
              .filter((r) => selectedIds.includes(r.vendor.id))
              .map((r) => (
                <li key={r.vendor.id}>{r.vendor.name}</li>
              ))}
          </ul>
          <div className="space-y-1.5">
            <label htmlFor="bulk-delete-confirm" className="block text-sm font-medium text-ink">
              Type <span className="select-all font-mono font-semibold text-bad">DELETE</span> to confirm
            </label>
            <Input id="bulk-delete-confirm" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="DELETE" />
          </div>
          {dialogError && (
            <p role="alert" className="text-sm font-medium text-bad">
              {dialogError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={isPending} onClick={closeConfirm} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={isPending || confirmText.trim() !== "DELETE"} className={SOLID_BAD}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-4 w-4" />}
              {isPending ? "Deleting…" : "Delete stores"}
            </button>
          </div>
        </form>
      </AdminDialog>

      {/* Fresh credentials: password hidden until revealed, held only in this component's state */}
      <AdminDialog
        open={credentialsModal !== null}
        onClose={() => setCredentialsModal(null)}
        tone="accent"
        icon={<KeyRound className="h-5 w-5" />}
        title={`Login for ${credentialsModal?.vendorName ?? ""}`}
        description="Send these to the owner privately."
      >
        {credentialsModal && (
          <>
            <CredentialsView credentials={{ loginId: credentialsModal.loginId, password: credentialsModal.password, loginUrl: credentialsModal.loginUrl }} storeName={credentialsModal.vendorName} />
            <div className="flex justify-end">
              <button type="button" onClick={() => setCredentialsModal(null)} className={buttonClass("secondary", "md")}>
                Done
              </button>
            </div>
          </>
        )}
      </AdminDialog>
    </div>
  );
}
