"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import { adminAddVendorNote } from "@/features/admin/vendor-actions";

/** Adds an internal note. Notes are admin-only and insert-only. */
export function VendorNoteForm({ vendorId }: { vendorId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await adminAddVendorNote({ vendorId, note });
          if (!res.ok) setError(res.error);
          else {
            setNote("");
            toast.success("Note added");
            router.refresh();
          }
        });
      }}
    >
      <label htmlFor="vendor-note" className="sr-only">
        Add an internal note
      </label>
      <textarea
        id="vendor-note"
        rows={2}
        maxLength={1000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Spoke to the owner about… Only admins see notes."
        aria-invalid={error ? true : undefined}
        className={cn(inputClass, "min-h-20 py-2.5")}
      />
      {error && (
        <p role="alert" className="text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || note.trim().length < 2} className={buttonClass("dark", "md")}>
        {pending ? "Saving…" : "Add note"}
      </button>
    </form>
  );
}
