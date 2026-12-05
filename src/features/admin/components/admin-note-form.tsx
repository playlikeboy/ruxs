"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { adminAddHouseholdNote } from "@/features/admin/ops-actions";

/** Adds one internal note to a household. Notes are kept, never edited. */
export function AdminHouseholdNoteForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-2 border-t border-line px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await adminAddHouseholdNote({ userId, note });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast.success("Note saved");
          setNote("");
          router.refresh();
        });
      }}
    >
      <label htmlFor="household-note" className="block text-sm font-medium text-ink">
        Add an internal note
      </label>
      <Textarea id="household-note" required minLength={3} maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Prefers a call before delivery" className="min-h-20" />
      {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">Admins only. The household never sees this.</p>
        <button type="submit" disabled={pending || note.trim().length < 3} className={buttonClass("dark", "sm")}>
          {pending ? "Saving…" : "Save note"}
        </button>
      </div>
    </form>
  );
}
