import { coverTheme } from "@/components/ui/cover-art";

/**
 * Drawn art for a product with no photo: the motif that matches its category,
 * then its name (art-painting -> arts, coding cards -> stem), otherwise the kits box.
 * The category goes first so "Watercolour paint set" in art-painting is not drawn as water.
 */
export function storeCoverTheme(...hints: (string | null | undefined)[]): string {
  for (const hint of hints) {
    const theme = coverTheme(hint);
    if (theme !== "store") return theme;
  }
  return "kits";
}
