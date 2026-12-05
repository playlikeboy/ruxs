"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, ChevronUp } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { TICKET_CATEGORIES, type TicketCategory, type TicketPriority, type TicketStatus } from "@/core/tickets";
import { adminUpdateTicket } from "@/features/admin/ops-actions";
import { TicketPriorityBadge, TicketStatusBadge } from "./ticket-status-badge";

export interface AdminTicket {
  id: string;
  number: string;
  userId: string;
  userName: string;
  userPhone: string;
  userEmail: string | null;
  vendorId: string | null;
  vendorName: string | null;
  category: string;
  subject: string;
  description: string;
  orderId: string | null;
  orderNumber: string | null;
  bookingId: string | null;
  bookingNumber: string | null;
  status: string;
  priority: string;
  adminNotes: string | null;
  resolution: string | null;
  assigneeId: string | null;
  assignee: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface Assignee {
  id: string;
  label: string;
  isMe: boolean;
}

const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const field = "min-h-11 w-full rounded-control border border-line bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-60 sm:text-sm";
const labelClass = "mb-1 block text-xs font-medium text-muted";

/** One ticket in the admin queue: read it, reply, set status and priority, hand it to an admin, keep internal notes. */
export function AdminTicketCard({ ticket, assignees, defaultOpen = false }: { ticket: AdminTicket; assignees: Assignee[]; defaultOpen?: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [expanded, setExpanded] = useState(defaultOpen);
  const [status, setStatus] = useState<TicketStatus>(ticket.status as TicketStatus);
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority as TicketPriority);
  const [assigneeId, setAssigneeId] = useState(ticket.assigneeId ?? "");
  const [resolution, setResolution] = useState(ticket.resolution ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const cat = TICKET_CATEGORIES[ticket.category as TicketCategory];
  const closed = ticket.status === "resolved" || ticket.status === "closed";
  const me = assignees.find((a) => a.isMe);
  const history = (ticket.adminNotes ?? "").split("\n").filter(Boolean);

  const save = (patch: { status?: TicketStatus; assigneeId?: string }, done: string) => {
    setError(null);
    start(async () => {
      const nextStatus = patch.status ?? status;
      const nextAssignee = patch.assigneeId ?? assigneeId;
      const res = await adminUpdateTicket({
        ticketId: ticket.id,
        status: nextStatus,
        priority,
        resolution: resolution.trim(),
        note: note.trim() || undefined,
        // Only send the owner when it changed, so the log has no repeat "assigned" rows.
        ...(nextAssignee !== (ticket.assigneeId ?? "") ? { assigneeId: nextAssignee } : {}),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(done);
      setStatus(nextStatus);
      setAssigneeId(nextAssignee);
      setNote("");
      router.refresh();
    });
  };

  return (
    <li className="rounded-card border border-line bg-surface">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span className="font-mono font-semibold text-ink">{ticket.number}</span>
            <span>{cat?.label ?? ticket.category}</span>
            <span className="w-full sm:w-auto">{timeFmt.format(new Date(ticket.createdAt))}</span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-ink">{ticket.subject}</h3>
          <p className="mt-1 text-sm text-muted">
            <Link href={`/admin/households/${encodeURIComponent(ticket.userId)}`} className="font-medium text-ink hover:underline">
              {ticket.userName}
            </Link>{" "}
            · <a href={`tel:${ticket.userPhone}`} className="tabular-nums hover:underline">{ticket.userPhone}</a>
            {ticket.vendorName && (
              <>
                {" "}
                · about{" "}
                {ticket.vendorId ? (
                  <Link href={`/admin/vendors/${ticket.vendorId}`} className="font-medium text-ink hover:underline">{ticket.vendorName}</Link>
                ) : (
                  <span className="font-medium text-ink">{ticket.vendorName}</span>
                )}
              </>
            )}
          </p>
          {!expanded && <p className="mt-2 line-clamp-2 text-sm text-ink">{ticket.description}</p>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          <div className="flex items-center gap-2">
            <TicketStatusBadge status={ticket.status} />
            <TicketPriorityBadge priority={ticket.priority} />
          </div>
          <p className="text-xs text-muted">{ticket.assignee ? `Owner: ${ticket.assignee}` : "No owner"}</p>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-controls={`${uid}-panel`}
            className={buttonClass("secondary", "sm", "ml-auto sm:ml-0")}
          >
            {expanded ? "Close" : "Open"}
            {expanded ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div id={`${uid}-panel`} className="space-y-4 border-t border-line p-4 text-sm">
          <div>
            <p className={labelClass}>What the household wrote</p>
            <p className="whitespace-pre-line leading-relaxed text-ink">{ticket.description}</p>
          </div>

          {(ticket.orderId || ticket.bookingId || ticket.userEmail) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {ticket.orderId && (
                <Link href={`/admin/orders/${ticket.orderId}`} className="font-medium text-accent hover:underline">
                  Order {ticket.orderNumber ?? ""}
                </Link>
              )}
              {ticket.bookingId && (
                <Link href={`/admin/bookings/${ticket.bookingId}`} className="font-medium text-accent hover:underline">
                  Booking {ticket.bookingNumber ?? ""}
                </Link>
              )}
              {ticket.userEmail && (
                <a href={`mailto:${ticket.userEmail}?subject=${encodeURIComponent(`[${ticket.number}] ${ticket.subject}`)}`} className="font-medium text-accent hover:underline">
                  Email {ticket.userEmail}
                </a>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={`${uid}-status`} className={labelClass}>Status</label>
              <select id={`${uid}-status`} value={status} disabled={pending} onChange={(e) => setStatus(e.target.value as TicketStatus)} className={field}>
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-priority`} className={labelClass}>Priority</label>
              <select id={`${uid}-priority`} value={priority} disabled={pending} onChange={(e) => setPriority(e.target.value as TicketPriority)} className={field}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-owner`} className={labelClass}>Owner</label>
              <select id={`${uid}-owner`} value={assigneeId} disabled={pending} onChange={(e) => setAssigneeId(e.target.value)} className={field}>
                <option value="">No owner</option>
                {assignees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                    {a.isMe ? " (you)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`${uid}-reply`} className={labelClass}>Reply to the household (they see this in the app)</label>
            <textarea
              id={`${uid}-reply`}
              rows={3}
              maxLength={1000}
              disabled={pending}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="e.g. We spoke to the store. A fresh meal was delivered at 2 pm and ₹150 was taken off your bill."
              className={field + " py-2.5"}
            />
          </div>

          <div>
            <label htmlFor={`${uid}-note`} className={labelClass}>Add an internal note (admins only)</label>
            <textarea id={`${uid}-note`} rows={2} maxLength={500} disabled={pending} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called the store, owner agreed to redeliver" className={field + " py-2.5"} />
          </div>

          {error && <p role="alert" className="rounded-control bg-blush px-3 py-2 text-sm font-medium text-bad">{error}</p>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {me && ticket.assigneeId !== me.id && (
              <button type="button" disabled={pending} onClick={() => save({ assigneeId: me.id }, "Ticket is now yours")} className={buttonClass("secondary", "md")}>
                Assign to me
              </button>
            )}
            {closed ? (
              <button type="button" disabled={pending} onClick={() => save({ status: "open" }, "Ticket reopened")} className={buttonClass("secondary", "md")}>
                Reopen
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => save({ status: "resolved" }, "Ticket resolved")} className={buttonClass("secondary", "md")}>
                Resolve
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => save({}, "Ticket saved")} className={buttonClass("dark", "md")}>
              {pending ? "Saving…" : "Save"}
            </button>
          </div>

          <div className="border-t border-line pt-3">
            <p className={labelClass}>Internal history</p>
            {history.length === 0 ? (
              <p className="text-sm text-muted">Nothing recorded yet. Changes and notes show here, newest first.</p>
            ) : (
              <ul className="space-y-1.5">
                {history.map((line, i) => (
                  <li key={i} className="break-words text-xs leading-relaxed text-muted">
                    {line}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
