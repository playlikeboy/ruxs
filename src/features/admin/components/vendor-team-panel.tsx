"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, UserMinus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { Input, inputClass } from "@/components/ui/field";
import { adminAddVendorMember, adminCancelVendorInvite, adminRemoveVendorMember, adminSetVendorMemberRole, adminTransferVendorOwnership } from "@/features/admin/vendor-actions";
import { AdminDialog } from "./admin-dialog";

type Role = "owner" | "staff" | "driver";

export interface TeamMember {
  userId: string;
  role: string;
  email: string | null;
  displayName: string | null;
  /** The generated merchant login (vendors.login_user_id). */
  isLogin: boolean;
  /** The login service no longer has this account. */
  missing: boolean;
  joined: string;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: string;
  sent: string;
}

// inputClass is full-width; the role picker is a fixed, narrow control.
const ROLE_SELECT = inputClass.replace("w-full", "w-28 shrink-0");

const ROLE_LABEL: Record<string, string> = { owner: "Owner", staff: "Staff", driver: "Rider" };

function memberName(m: TeamMember) {
  if (m.isLogin) return m.displayName ?? "Merchant login";
  return m.displayName ?? m.email ?? `User ${m.userId.slice(0, 8)}`;
}

/** Everyone who can open the store's panel: change roles, remove people, add by email, transfer ownership. */
export function VendorTeamPanel({ vendorId, vendorName, loginId, members, invites }: { vendorId: string; vendorName: string; loginId: string | null; members: TeamMember[]; invites: TeamInvite[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [addError, setAddError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [transferTo, setTransferTo] = useState<TeamMember | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  const owners = members.filter((m) => m.role === "owner").length;
  const run = (work: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string, onError: (e: string) => void = (e) => toast.error(e), after?: () => void) =>
    startTransition(async () => {
      const res = await work();
      if (!res.ok) onError(res.error);
      else {
        toast.success(done);
        after?.();
        router.refresh();
      }
    });

  const closeDialogs = () => {
    setRemoving(null);
    setTransferTo(null);
    setConfirmName("");
    setDialogError(null);
  };
  const nameTyped = confirmName.trim().toLowerCase() === vendorName.trim().toLowerCase();

  return (
    <div className="space-y-5">
      {members.length === 0 ? (
        <p className="rounded-[12px] bg-bg px-3 py-4 text-sm text-muted">No one can sign in to this store yet. Generate the merchant login above, or add someone by email below.</p>
      ) : (
        <ul className="divide-y divide-line rounded-[12px] border border-line">
          {members.map((m) => {
            const lastOwner = m.role === "owner" && owners <= 1;
            return (
              <li key={m.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-sm font-semibold text-ink">{memberName(m)}</p>
                  <p className="truncate text-xs text-muted">
                    {m.isLogin ? `Merchant login${loginId ? ` · ${loginId}` : ""}` : (m.email ?? "Email not available")}
                    {m.missing ? " · account missing in the login service" : ""} · since {m.joined}
                  </p>
                </div>
                <label className="sr-only" htmlFor={`role-${m.userId}`}>
                  Role for {memberName(m)}
                </label>
                <select
                  id={`role-${m.userId}`}
                  value={m.role}
                  disabled={pending || lastOwner}
                  title={lastOwner ? "A store needs at least one owner" : undefined}
                  onChange={(e) => run(() => adminSetVendorMemberRole({ vendorId, userId: m.userId, role: e.target.value }), "Role changed")}
                  className={ROLE_SELECT}
                >
                  <option value="owner">Owner</option>
                  <option value="staff">Staff</option>
                  <option value="driver">Rider</option>
                </select>
                {m.role !== "owner" && (
                  <button type="button" disabled={pending} onClick={() => setTransferTo(m)} className={buttonClass("secondary", "md", "shrink-0")}>
                    <Crown className="h-4 w-4" aria-hidden="true" /> Make sole owner
                  </button>
                )}
                {!m.isLogin && !lastOwner && (
                  <button type="button" disabled={pending} onClick={() => setRemoving(m)} aria-label={`Remove ${memberName(m)}`} title="Remove from team" className={buttonClass("danger", "md", "w-11 shrink-0 px-0")}>
                    <UserMinus className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {invites.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">Invites not yet used</h3>
          <ul className="divide-y divide-line rounded-[12px] border border-line">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{i.email}</p>
                  <p className="text-xs text-muted">
                    {ROLE_LABEL[i.role] ?? i.role} · invited {i.sent}
                  </p>
                </div>
                <button type="button" disabled={pending} onClick={() => run(() => adminCancelVendorInvite({ vendorId, inviteId: i.id }), "Invite withdrawn")} aria-label={`Withdraw invite for ${i.email}`} title="Withdraw invite" className={buttonClass("secondary", "md", "w-11 shrink-0 px-0")}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        className="space-y-2 rounded-[12px] bg-bg p-3"
        onSubmit={(e) => {
          e.preventDefault();
          setAddError(null);
          startTransition(async () => {
            const res = await adminAddVendorMember({ vendorId, email, role });
            if (!res.ok) setAddError(res.error);
            else {
              toast.success(res.invited ? "Invite saved. They get access the first time they sign in with that email." : "Added to the team");
              setEmail("");
              router.refresh();
            }
          });
        }}
      >
        <h3 className="text-sm font-semibold text-ink">Add someone by email</h3>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="member-email">
            Email
          </label>
          <Input id="member-email" type="email" inputMode="email" autoComplete="off" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" aria-invalid={addError ? true : undefined} className="!w-auto min-w-0 flex-1 basis-56" />
          <label className="sr-only" htmlFor="member-role">
            Role
          </label>
          <select id="member-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={ROLE_SELECT}>
            <option value="owner">Owner</option>
            <option value="staff">Staff</option>
            <option value="driver">Rider</option>
          </select>
          <button type="submit" disabled={pending} className={buttonClass("dark", "md")}>
            <UserPlus className="h-4 w-4" aria-hidden="true" /> Add
          </button>
        </div>
        <p role={addError ? "alert" : undefined} className={addError ? "text-sm font-medium text-bad" : "text-xs text-muted"}>
          {addError ?? "Someone who already signs in to RUXs with this email is added straight away. Anyone else is invited and joins when they first sign in with it."}
        </p>
      </form>

      <AdminDialog open={removing !== null} onClose={closeDialogs} busy={pending} icon={<UserMinus className="h-5 w-5" />} title={`Remove ${removing ? memberName(removing) : ""}?`} description="They lose access to this store's panel straight away. You can add them again later.">
        {dialogError && (
          <p role="alert" className="text-sm font-medium text-bad">
            {dialogError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" disabled={pending} onClick={closeDialogs} className={buttonClass("secondary", "md")}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={() => removing && run(() => adminRemoveVendorMember({ vendorId, userId: removing.userId }), "Removed from the team", setDialogError, closeDialogs)} className={buttonClass("danger", "md")}>
            {pending ? "Removing…" : "Remove"}
          </button>
        </div>
      </AdminDialog>

      <AdminDialog
        open={transferTo !== null}
        onClose={closeDialogs}
        busy={pending}
        tone="accent"
        icon={<Crown className="h-5 w-5" />}
        title="Transfer ownership?"
        description={`${transferTo ? memberName(transferTo) : ""} becomes the only owner. Every current owner becomes staff.`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (transferTo && nameTyped) run(() => adminTransferVendorOwnership({ vendorId, userId: transferTo.userId, confirmName }), "Ownership transferred", setDialogError, closeDialogs);
          }}
        >
          <p className="rounded-[12px] bg-bg px-3 py-2.5 text-sm text-muted">The payout UPI ID, phone number and login ID do not change. Update them under Edit details if the business changed hands.</p>
          <div className="space-y-1.5">
            <label htmlFor="transfer-confirm" className="block text-sm font-medium text-ink">
              Type <span className="select-all font-mono font-semibold text-ink">{vendorName}</span> to confirm
            </label>
            <Input id="transfer-confirm" autoComplete="off" autoCapitalize="off" spellCheck={false} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={vendorName} />
          </div>
          {dialogError && (
            <p role="alert" className="text-sm font-medium text-bad">
              {dialogError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={pending} onClick={closeDialogs} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={pending || !nameTyped} className={buttonClass("primary", "md")}>
              {pending ? "Transferring…" : "Transfer ownership"}
            </button>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}
