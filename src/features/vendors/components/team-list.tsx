"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cancelInvite, removeTeamMember } from "@/features/vendors/actions";

export interface TeamMemberRow {
  userId: string;
  role: string;
  email: string | null;
  joinedOn: string;
  isYou: boolean;
}

export interface PendingInviteRow {
  id: string;
  email: string;
  role: string;
}

const ROLE_LABEL: Record<string, string> = { owner: "Owner", staff: "Staff", driver: "Rider" };

/** Who can open this panel, with remove and withdraw for the owner. */
export function TeamList({ slug, members, invites }: { slug: string; members: TeamMemberRow[]; invites: PendingInviteRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(task: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    startTransition(async () => {
      const res = await task();
      if (!res.ok) toast.error(res.error ?? "Something went wrong");
      else {
        toast.success(success);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-muted">Active team ({members.length})</h3>
        {members.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No team members have joined yet.</p>
        ) : (
          <ul className="mt-1">
            {members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 text-sm first:border-t-0">
                <div className="min-w-0">
                  <p className="break-all font-medium text-ink">
                    {m.email ?? "Signed-in account"}
                    {m.isYou && <span className="font-normal text-muted"> (you)</span>}
                  </p>
                  <p className="text-xs text-muted">Joined {m.joinedOn}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{ROLE_LABEL[m.role] ?? m.role}</Badge>
                  {m.role !== "owner" && !m.isYou && (
                    <button
                      type="button"
                      disabled={pending}
                      className={buttonClass("danger", "sm")}
                      onClick={() =>
                        window.confirm(`Remove ${m.email ?? "this person"}? They lose access to this panel straight away.`) &&
                        run(() => removeTeamMember({ slug, userId: m.userId }), "Removed from your team")
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {invites.length > 0 && (
        <div className="border-t border-line pt-3">
          <h3 className="text-sm font-semibold text-muted">Waiting to sign in ({invites.length})</h3>
          <ul className="mt-1">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2 text-sm first:border-t-0">
                <span className="min-w-0 break-all font-medium text-ink">{invite.email}</span>
                <div className="flex items-center gap-2">
                  <Badge tone="warn">{ROLE_LABEL[invite.role] ?? invite.role} · not joined</Badge>
                  <button
                    type="button"
                    disabled={pending}
                    className={buttonClass("ghost", "sm")}
                    onClick={() =>
                      window.confirm(`Withdraw the invite for ${invite.email}?`) &&
                      run(() => cancelInvite({ slug, inviteId: invite.id }), "Invite withdrawn")
                    }
                  >
                    Withdraw
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
