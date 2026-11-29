"use client";

import { useState } from "react";
import { Pencil, Trash2, UsersRound } from "lucide-react";
import { saveChildAction, deleteChildAction } from "../actions";
import { ListGroup } from "@/components/app-ui/list-row";
import { Section } from "@/components/app-ui/section";
import { Avatar } from "@/components/app-ui/thumb";
import { AppButton, IconButton } from "@/components/app-ui/button";
import { AppField, inputClass } from "@/components/app-ui/field";
import { Notice } from "@/components/app-ui/notice";
import { AppEmptyState } from "@/components/app-ui/empty-state";
import { STANDARD_SCHOOL_CLASSES, calculateAge } from "@/core/kids/age-eligibility";

interface ChildItem {
  id: string;
  displayName: string;
  birthYear: number | null;
  birthDate: string | null;
  schoolClass: string | null;
  activityNotes: string | null;
}

/**
 * The household's children: one list (Avatar rows with Edit and Remove), then
 * one form that adds a child or edits the one picked. "Save child" is the
 * screen's only primary action.
 */
export function ChildrenManager({ initialChildren }: { initialChildren: ChildItem[] }) {
  const [children, setChildren] = useState<ChildItem[]>(initialChildren);
  const [editingChild, setEditingChild] = useState<ChildItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [birthYear, setBirthYear] = useState<number>(2019);
  const [schoolClass, setSchoolClass] = useState<string>("Class 1");
  const [activityNotes, setActivityNotes] = useState("");
  const thisYear = new Date().getFullYear();

  const startEdit = (child: ChildItem) => {
    setEditingChild(child);
    setDisplayName(child.displayName);
    setBirthYear(child.birthYear || 2019);
    setSchoolClass(child.schoolClass || "Class 1");
    setActivityNotes(child.activityNotes || "");
    setError(null);
    setSaved(null);
    requestAnimationFrame(() => document.getElementById("child-name")?.focus());
  };

  const resetForm = () => {
    setEditingChild(null);
    setDisplayName("");
    setBirthYear(2019);
    setSchoolClass("Class 1");
    setActivityNotes("");
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(null);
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
        setChildren((prev) => prev.map((c) => (c.id === editingChild.id ? { ...c, displayName, birthYear, schoolClass, activityNotes } : c)));
      } else if (res.childId) {
        setChildren((prev) => [...prev, { id: res.childId!, displayName, birthYear, birthDate: null, schoolClass, activityNotes }]);
      }
      setSaved(`${displayName} saved.`);
      resetForm();
    } catch {
      setError("Could not save. Check your connection and try again.");
    } finally {
      setIsPending(false);
    }
  };

  const handleDelete = async (child: ChildItem) => {
    if (!confirm(`Remove ${child.displayName}'s profile?`)) return;
    setIsPending(true);
    setError(null);
    setSaved(null);

    try {
      const res = await deleteChildAction({ childId: child.id });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setChildren((prev) => prev.filter((c) => c.id !== child.id));
      if (editingChild?.id === child.id) resetForm();
    } catch {
      setError("Could not remove the profile. Try again.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      {error && (
        <Notice kind="bad" title="That didn't work">
          {error}
        </Notice>
      )}
      {saved && (
        <div role="status">
          <Notice kind="good" title={saved} />
        </div>
      )}

      <Section title="Your children" lead="Private. A teacher sees only the child you book for." tone="kids">
        {children.length === 0 ? (
          <AppEmptyState tone="kids" framed size="compact" icon={UsersRound} title="No children added yet" body="Add your child once; booking then checks the age fits." />
        ) : (
          <ListGroup tone="kids" label="Your children">
            {children.map((child) => {
              const age = calculateAge(child.birthYear);
              const sub = [age > 0 ? `Age ${age}` : null, child.schoolClass].filter(Boolean).join(" · ");
              return (
                <li key={child.id} className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-2">
                  <Avatar tone="kids" size="sm" name={child.displayName} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ui-body font-semibold text-kids-ink">{child.displayName}</span>
                    {sub && <span className="block truncate text-ui-caption text-kids-muted">{sub}</span>}
                  </span>
                  <IconButton tone="kids" icon={Pencil} label={`Edit ${child.displayName}`} disabled={isPending} onClick={() => startEdit(child)} />
                  <IconButton tone="kids" icon={Trash2} label={`Remove ${child.displayName}`} disabled={isPending} onClick={() => handleDelete(child)} className="hover:text-bad" />
                </li>
              );
            })}
          </ListGroup>
        )}
      </Section>

      <Section title={editingChild ? `Edit ${editingChild.displayName}` : children.length === 0 ? "Add a child" : "Add another child"} id="sec-child-form" tone="kids">
        <form onSubmit={handleSave} className="space-y-4">
          <AppField tone="kids" label="Name or nickname" htmlFor="child-name">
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
              className={inputClass("kids")}
            />
          </AppField>

          <div className="grid grid-cols-2 gap-3">
            <AppField tone="kids" label="Birth year" htmlFor="child-birth-year">
              <select id="child-birth-year" value={birthYear} onChange={(e) => setBirthYear(parseInt(e.target.value, 10))} className={inputClass("kids", "px-3")}>
                {Array.from({ length: 14 }, (_, i) => thisYear - 3 - i).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} ({thisYear - yr} yrs)
                  </option>
                ))}
              </select>
            </AppField>
            <AppField tone="kids" label="School class" htmlFor="child-class">
              <select id="child-class" value={schoolClass} onChange={(e) => setSchoolClass(e.target.value)} className={inputClass("kids", "px-3")}>
                {STANDARD_SCHOOL_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </AppField>
          </div>

          <AppField tone="kids" label="Notes for teachers" optional htmlFor="child-notes" hint="Allergies, interests, anything a teacher should know">
            <input
              id="child-notes"
              type="text"
              maxLength={500}
              value={activityNotes}
              onChange={(e) => setActivityNotes(e.target.value)}
              aria-describedby="child-notes-hint"
              className={inputClass("kids")}
            />
          </AppField>

          <div className="flex flex-col gap-2">
            <AppButton tone="kids" type="submit" block pending={isPending}>
              {isPending ? "Saving…" : editingChild ? "Save changes" : "Save child"}
            </AppButton>
            {editingChild && (
              <AppButton tone="kids" variant="quiet" block onClick={resetForm}>
                Cancel editing
              </AppButton>
            )}
          </div>
        </form>
      </Section>
    </>
  );
}
