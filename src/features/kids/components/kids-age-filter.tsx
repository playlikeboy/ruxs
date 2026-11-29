import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { TONE } from "@/components/app-ui/tone";
import { KIDS_AGE_BRACKETS, type KidsAgeBracketId } from "@/core/kids";

/**
 * The four age buttons on a kids Catalog, as real links. It looks exactly like
 * the kit's AgeLinks, but each link keeps the page's other filters (topic,
 * search) and tapping the active age clears it. AgeLinks only appends `?age=`,
 * so it can't do either; this is the local composition until the kit grows an
 * `hrefFor` prop.
 */
export function KidsAgeFilter({ active, hrefFor }: { active: KidsAgeBracketId; hrefFor: (age: KidsAgeBracketId) => string }) {
  const t = TONE.kids;
  const brackets = KIDS_AGE_BRACKETS.filter((b) => b.id !== "all");
  return (
    <nav aria-label="Child's age">
      <ul role="list" className="grid grid-cols-4 gap-2">
        {brackets.map((b) => {
          const on = active === b.id;
          return (
            <li key={b.id}>
              <Link
                href={hrefFor(on ? "all" : b.id)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex min-h-12 items-center justify-center rounded-ui-kids border text-ui-title font-semibold tabular-nums transition-colors duration-150",
                  t.focus,
                  on ? t.selected : cn(t.surface, t.border, t.ink, t.hoverBorder)
                )}
              >
                <span className="sr-only">Ages </span>
                {b.label.replace(/\s*yrs?$/i, "")}
                <span className="sr-only">{on ? " years, selected. Tap to show all ages" : " years"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Build a catalog URL from the current filters, dropping empty and "all" values. */
export function kidsCatalogHref(path: string, params: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && v !== "all") qs.set(k, v);
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}
