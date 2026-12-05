import { rupeesToPaise } from "@/core/money";
import { STORE_MAX_IMAGES, discountPercent } from "@/core/store";

/**
 * The seller-portal product form as typed: every number is still text. Pure
 * helpers turn it into the saveStoreProduct payload (integer paise) and say
 * what is wrong with it before the server is asked.
 */
export interface ProductDraft {
  name: string;
  slug: string;
  categoryId: string;
  sku: string;
  brand: string;
  tagline: string;
  description: string;
  /** Rupees. */
  price: string;
  /** Rupees, blank = none. */
  mrp: string;
  gstPercent: string;
  initialStock: string;
  lowStockAt: string;
  ageMin: string;
  /** Blank = no upper limit. */
  ageMax: string;
  /** Comma separated. */
  skills: string;
  /** One per line. */
  boxContents: string;
  safetyNotes: string;
  images: string[];
  weightGrams: string;
  isFeatured: boolean;
  isActive: boolean;
}

export type ProductDraftErrors = Partial<Record<keyof ProductDraft, string>>;

const WHOLE = /^\d+$/;
/** Plain rupees with at most two decimals: "349", "349.5", "349.50". */
const RUPEES = /^\d+(\.\d{1,2})?$/;
const MAX_RUPEES = 1_000_000;

export function splitSkills(text: string): string[] {
  return [...new Set(text.split(",").map((s) => s.trim()).filter(Boolean))];
}

export function splitLines(text: string): string[] {
  return [...new Set(text.split("\n").map((s) => s.trim()).filter(Boolean))];
}

function wholeIn(v: string, min: number, max: number): boolean {
  const t = v.trim();
  return WHOLE.test(t) && Number(t) >= min && Number(t) <= max;
}

/** Field → message for everything that would be refused. Empty object = good to send. */
export function validateProductDraft(d: ProductDraft, opts: { isNew: boolean }): ProductDraftErrors {
  const e: ProductDraftErrors = {};
  if (d.name.trim().length < 3) e.name = "Give the product a name of at least 3 characters";
  if (!d.categoryId) e.categoryId = "Pick a category";

  const sku = d.sku.trim();
  if (sku.length < 2) e.sku = "Add a SKU of at least 2 characters";
  else if (!/^[A-Z0-9][A-Z0-9-_]*$/i.test(sku)) e.sku = "Use letters, numbers, - and _ only, starting with a letter or number";

  const slug = d.slug.trim();
  if (slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) e.slug = "Use lowercase letters and numbers joined by single dashes";
  else if (slug && slug.length < 2) e.slug = "The web address is too short";

  const price = d.price.trim();
  if (!price) e.price = "Enter the price";
  else if (!RUPEES.test(price)) e.price = "Enter rupees like 349 or 349.50";
  else if (rupeesToPaise(price) <= 0) e.price = "The price must be more than ₹0";
  else if (Number(price) > MAX_RUPEES) e.price = "That price is over ₹10 lakh. Check for a typo.";

  const mrp = d.mrp.trim();
  if (mrp) {
    if (!RUPEES.test(mrp)) e.mrp = "Enter rupees like 499 or 499.50";
    else if (Number(mrp) > MAX_RUPEES) e.mrp = "That MRP is over ₹10 lakh. Check for a typo.";
    else if (!e.price && rupeesToPaise(mrp) < rupeesToPaise(price)) e.mrp = "MRP can't be below the price. Leave it blank if there is no MRP.";
  }

  if (opts.isNew && d.initialStock.trim() && !wholeIn(d.initialStock, 0, 100_000)) e.initialStock = "Enter a whole number from 0 to 1,00,000";
  if (d.lowStockAt.trim() && !wholeIn(d.lowStockAt, 0, 10_000)) e.lowStockAt = "Enter a whole number from 0 to 10,000";
  if (d.weightGrams.trim() && !wholeIn(d.weightGrams, 1, 100_000)) e.weightGrams = "Enter the weight in whole grams, 1 to 1,00,000";

  if (d.ageMin.trim() && !wholeIn(d.ageMin, 0, 18)) e.ageMin = "Enter an age from 0 to 18";
  if (d.ageMax.trim()) {
    if (!wholeIn(d.ageMax, 0, 18)) e.ageMax = "Enter an age from 0 to 18, or leave it blank";
    else if (!e.ageMin && Number(d.ageMax) < Number(d.ageMin || 0)) e.ageMax = "Max age must be at least the min age";
  }

  const skills = splitSkills(d.skills);
  if (skills.length > 12) e.skills = "Up to 12 skills";
  else if (skills.some((s) => s.length > 40)) e.skills = "Keep each skill under 40 characters";

  const box = splitLines(d.boxContents);
  if (box.length > 40) e.boxContents = "Up to 40 lines";
  else if (box.some((s) => s.length > 120)) e.boxContents = "Keep each line under 120 characters";

  if (d.images.length > STORE_MAX_IMAGES) e.images = `Up to ${STORE_MAX_IMAGES} photos`;
  return e;
}

/** The saveStoreProduct input. Call only on a draft that passed validateProductDraft. */
export function productDraftPayload(d: ProductDraft, opts: { id?: string; isNew: boolean }) {
  const whole = (v: string, fallback: number) => (v.trim() ? Number(v.trim()) : fallback);
  return {
    id: opts.id,
    name: d.name,
    slug: d.slug.trim(),
    categoryId: d.categoryId,
    sku: d.sku,
    brand: d.brand,
    tagline: d.tagline,
    description: d.description,
    pricePaise: rupeesToPaise(d.price.trim()),
    mrpPaise: d.mrp.trim() ? rupeesToPaise(d.mrp.trim()) : null,
    gstBps: Math.round(Number(d.gstPercent) * 100),
    lowStockAt: whole(d.lowStockAt, 0),
    ageMin: whole(d.ageMin, 0),
    ageMax: d.ageMax.trim() ? Number(d.ageMax.trim()) : null,
    skills: splitSkills(d.skills),
    boxContents: splitLines(d.boxContents),
    safetyNotes: d.safetyNotes,
    images: d.images,
    weightGrams: d.weightGrams.trim() ? Number(d.weightGrams.trim()) : null,
    isFeatured: d.isFeatured,
    isActive: d.isActive,
    ...(opts.isNew ? { initialStock: whole(d.initialStock, 0) } : {}),
  };
}

/** "25% off MRP" for the price fields, or null when there is nothing to show. */
export function draftDiscountNote(d: Pick<ProductDraft, "price" | "mrp">): string | null {
  if (!RUPEES.test(d.price.trim()) || !RUPEES.test(d.mrp.trim())) return null;
  const price = rupeesToPaise(d.price.trim());
  const mrp = rupeesToPaise(d.mrp.trim());
  if (price <= 0 || mrp < price) return null;
  if (mrp === price) return "Same as the price, so no saving is shown.";
  const off = discountPercent(price, mrp);
  return off > 0 ? `Households see ${off}% off.` : "Under 1% off, so no saving is shown.";
}

/** Things worth a second look before a product goes live. Not errors. */
export function goLiveWarnings(d: ProductDraft, opts: { stock: number; categoryHidden: boolean }): string[] {
  if (!d.isActive) return [];
  const out: string[] = [];
  if (d.images.length === 0) out.push("It has no photo, so households see a blank tile.");
  if (opts.stock <= 0) out.push("It has no stock, so it shows as out of stock.");
  if (opts.categoryHidden) out.push("Its category is hidden, so households can't see or buy it until the category is shown.");
  if (!d.description.trim()) out.push("It has no description.");
  return out;
}
