"use client";

import { useState } from "react";
import { Plus, User, Trash2, Edit2, ShieldAlert, UsersRound } from "lucide-react";
import { saveChildAction, deleteChildAction } from "../actions";
import { ListGroup } from "@/components/app-ui/list-row";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { actionClass } from "@/components/app-ui/tone";
import { STANDARD_SCHOOL_CLASSES, calculateAge } from "@/core/kids/age-eligibility";

interface ChildItem {
  id: string;
  displayName: string;
  birthYear: number | null;
  birthDate: string | null;
  schoolClass: string | null;
  activityNotes: string | null;
}

export function ChildrenManager({ initialChildren }: { initialChildren: ChildItem[] }) {
  const [children, setChildren] = useState<ChildItem[]>(initialChildren);
  const [editingChild, setEditingChild] = useState<ChildItem | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  // Form states
  const [displayName, setDisplayName] = useState("");
  const [birthYear, setBirthYear] = useState<number>(2019);
  const [schoolClass, setSchoolClass] = useState<string>("Class 1");
  const [activityNotes, setActivityNotes] = useState("");

  const startEdit = (child: ChildItem) => {
    setEditingChild(child);
    setDisplayName(child.displayName);
    setBirthYear(child.birthYear || 2019);
    setSchoolClass(child.schoolClass || "Class 1");
    setActivityNotes(child.activityNotes || "");
    setIsAdding(true);
    setError(null);
  };

  const resetForm = () => {
    setEditingChild(null);
    setDisplayName("");
    setBirthYear(2019);
    setSchoolClass("Class 1");
    setActivityNotes("");
    setIsAdding(false);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      const res = await saveChildAction({
        id: editingChild?.id,
        displayName,
        birthYear,
        schoolClass,
        activityNotes,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      if (editingChild) {
        setChildren((prev) =>
          prev.map((c) =>
            c.id === editingChild.id
              ? { ...c, displayName, birthYear, schoolClass, activityNotes }
              : c
          )
        );
      } else if (res.childId) {
        setChildren((prev) => [
          ...prev,
          {
            id: res.childId!,
            displayName,
            birthYear,
            birthDate: null,
            schoolClass,
            activityNotes,
          },
        ]);
      }
      resetForm();
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setIsPending(false);
    }
  };

  const handleDelete = async (childId: string) => {
    if (!confirm("Remove this child profile?")) return;
    setIsPending(true);
    setError(null);

    try {
      const res = await deleteChildAction({ childId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setChildren((prev) => prev.filter((c) => c.id !== childId));
    } catch {
      setError("Failed to delete child profile.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="flex items-center gap-2 text-[15px] font-semibold text-bad">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {children.length === 0 && !isAdding ? (
        <AppEmptyState tone="kids" framed icon={UsersRound} title="No children added yet" body="Add your child once; booking then checks the age fits." />
      ) : children.length > 0 ? (
        <ListGroup tone="kids" label="Children">
          {children.map((child) => {
            const age = calculateAge(child.birthYear);
            const sub = [age > 0 ? `Age ${age}` : null, child.schoolClass].filter(Boolean).join(" · ");
            return (
              <li key={child.id} className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-kids-cream text-kids-ink" aria-hidden="true">
                  <User className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-kids-ink">{child.displayName}</span>
                  {sub && <span className="block truncate text-[13px] text-kids-ink/75">{sub}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => startEdit(child)}
                  aria-label={`Edit ${child.displayName}`}
                  disabled={isPending}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-kids-ink/75 hover:bg-kids-cream hover:text-kids-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink disabled:opacity-50"
                >
                  <Edit2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(child.id)}
                  aria-label={`Remove ${child.displayName}`}
                  disabled={isPending}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-kids-ink/75 hover:bg-bad/5 hover:text-bad focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kids-ink disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ListGroup>
      ) : null}

      {/* Add / Edit Form */}
      {isAdding ? (
        <form
          onSubmit={handleSave}
          className="space-y-3 rounded-[20px] border border-kids-ink/10 bg-white p-4"
        >
          <h2 className="font-kids text-[17px] font-semibold text-kids-ink">
            {editingChild ? "Edit child profile" : "Add a child"}
          </h2>

          <div>
            <label htmlFor="child-name" className="block text-[15px] font-semibold text-kids-ink">Name or nickname</label>
            <input
              id="child-name"
              type="text"
              required
              minLength={2}
              maxLength={50}
              autoComplete="off"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Aarav"
              className="mt-1 w-full rounded-[12px] border border-kids-ink/15 bg-white px-3 py-2 text-base text-kids-ink placeholder:text-kids-ink/45"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="child-birth-year" className="block text-[15px] font-semibold text-kids-ink">Birth year</label>
              <select
                id="child-birth-year"
                value={birthYear}
                onChange={(e) => setBirthYear(parseInt(e.target.value, 10))}
                className="mt-1 w-full rounded-[12px] border border-kids-ink/15 bg-white px-3 py-2 text-base text-kids-ink placeholder:text-kids-ink/45"
              >
                {Array.from({ length: 14 }, (_, i) => new Date().getFullYear() - 3 - i).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} ({new Date().getFullYear() - yr} yrs)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="child-class" className="block text-[15px] font-semibold text-kids-ink">School class</label>
              <select
                id="child-class"
                value={schoolClass}
                onChange={(e) => setSchoolClass(e.target.value)}
                className="mt-1 w-full rounded-[12px] border border-kids-ink/15 bg-white px-3 py-2 text-base text-kids-ink placeholder:text-kids-ink/45"
              >
                {STANDARD_SCHOOL_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="child-notes" className="block text-[15px] font-semibold text-kids-ink">
              Notes for teachers (optional)
            </label>
            <input
              id="child-notes"
              type="text"
              maxLength={500}
              value={activityNotes}
              onChange={(e) => setActivityNotes(e.target.value)}
              placeholder="Allergies, interests, anything a teacher should know"
              className="mt-1 w-full rounded-[12px] border border-kids-ink/15 bg-white px-3 py-2 text-base text-kids-ink placeholder:text-kids-ink/45"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className={actionClass("kids", "secondary")}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className={actionClass("kids")}
            >
              {isPending ? "Saving…" : editingChild ? "Save changes" : "Add child"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className={actionClass("kids", "primary", "w-full")}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{children.length === 0 ? "Add a child" : "Add another child"}</span>
        </button>
      )}
    </div>
  );
}
