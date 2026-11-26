import { AppIcon } from "@/components/ui/app-icon";
import Link from "next/link";
import type { Category } from "@/features/platform/queries";

/** Category strip: icon over label, underline on the active one. */
export function CategoryBar({ categories, active }: { categories: Category[]; active?: string }) {
  return (
    <nav aria-label="Categories" className="-mx-4 flex gap-6 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {categories.map((k) => {
        const isActive = active === k.id;
        return (
          <Link
            key={k.id}
            href={isActive ? "/app" : `/app/category/${k.id}`}
            aria-current={isActive ? "page" : undefined}
            className={
              "flex min-h-11 shrink-0 flex-col items-center gap-1 border-b-2 pb-2.5 pt-1 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent " +
              (isActive ? "border-ink text-ink" : "border-transparent text-muted hover:border-line hover:text-ink")
            }
          >
            <AppIcon name={k.id} className={"h-6 w-6 " + (isActive ? "text-accent" : "text-ink/70")} />
            {k.shortLabel}
          </Link>
        );
      })}
    </nav>
  );
}
