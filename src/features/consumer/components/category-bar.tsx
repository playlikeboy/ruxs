import { ChipLinks } from "@/components/app-ui/chip-links";
import type { Category } from "@/features/platform/queries";

/** Category filter chips: real links, the current one filled. "All" goes back to every nearby store. */
export function CategoryBar({ categories, active, allHref = "/app/search" }: { categories: Category[]; active?: string; allHref?: string }) {
  return (
    <ChipLinks
      label="Categories"
      active={active ?? "all"}
      items={[{ key: "all", label: "All", href: allHref }, ...categories.map((k) => ({ key: k.id, label: k.shortLabel, href: `/app/category/${k.id}` }))]}
    />
  );
}
