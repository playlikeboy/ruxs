/**
 * Chart colours, derived from the RUXs tokens in globals.css (forest green,
 * terracotta accent, water blue, butter, gift pink) and stepped to data-mark
 * strength. The ORDER is part of the palette: neighbours were checked for
 * colour-blind separation with the dataviz validator (worst adjacent pair
 * ΔE 17.2 protan, 18.0 normal vision, on a white surface). Amber and pink sit
 * under 3:1 against white, so every chart ships a legend and a data table.
 * Never append a seventh hue: fold the tail into OTHER instead.
 */
export const SERIES = ["#0E7A58", "#D9A21B", "#BD4B2A", "#E58AB3", "#2469A6", "#12A39A"] as const;

/** Folded tail ("Other") and the previous-period comparison line. */
export const OTHER = "#A8A295";
export const PREVIOUS = "#B4AEA2";

/** One-hue ordered steps for funnel stages, light to dark (validated with --ordinal). */
export const ORDINAL = ["#7FBF98", "#55A67C", "#2F8C62", "#12714C", "#07583F", "#033D2B"] as const;

/** One-hue magnitude steps for heatmaps and cohort cells; index 0 is "nothing". */
export const SEQUENTIAL = ["#F4F0E8", "#CFE6D5", "#9FCFB0", "#62AD84", "#2F8C62", "#07583F"] as const;

const DARK_TEXT = new Set<string>(["#D9A21B", "#E58AB3", "#12A39A", OTHER, "#7FBF98", "#55A67C", "#F4F0E8", "#CFE6D5", "#9FCFB0", "#62AD84"]);

/** Text colour for a label printed inside a fill. */
export function textOn(fill: string): string {
  return DARK_TEXT.has(fill) ? "#20241F" : "#FFFFFF";
}

/** Magnitude step for a value on a 0..max scale. Zero is always the empty step. */
export function sequentialStep(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(SEQUENTIAL.length - 1, Math.max(1, Math.ceil(((SEQUENTIAL.length - 1) * value) / max)));
}

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
}
