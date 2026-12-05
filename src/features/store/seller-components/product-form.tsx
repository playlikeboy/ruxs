"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { STORE_MAX_IMAGES, ageRangeLabel, storeSlug } from "@/core/store";
import { saveStoreProduct } from "../actions";
import { draftDiscountNote, goLiveWarnings, productDraftPayload, validateProductDraft, type ProductDraft, type ProductDraftErrors } from "../product-draft";
import type { AdminStoreProduct } from "../types";
import { ProductPhotos } from "./product-photos";
import { ErrorNote } from "./seller-ui";
import { paiseToInput } from "./store-labels";
import { useLeaveConfirm } from "./use-unsaved-guard";

type Draft = ProductDraft;

/** Which input to focus for the first problem, in page order. */
const FIELD_IDS: [keyof Draft, string][] = [
  ["name", "sp-name"],
  ["categoryId", "sp-cat"],
  ["sku", "sp-sku"],
  ["slug", "sp-slug"],
  ["price", "sp-price"],
  ["mrp", "sp-mrp"],
  ["initialStock", "sp-stock"],
  ["lowStockAt", "sp-low"],
  ["weightGrams", "sp-weight"],
  ["ageMin", "sp-amin"],
  ["ageMax", "sp-amax"],
  ["skills", "sp-skills"],
  ["boxContents", "sp-box"],
];

function Problem({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-bad">
      {children}
    </p>
  );
}

const GST_OPTIONS = ["0", "5", "12", "18", "28"];

/** `copy` starts a new product from an existing one: same details, but its own name, SKU, web address and stock. */
function fromProduct(p: AdminStoreProduct | null, defaultCategory: string, copy = false): Draft {
  return {
    name: p ? (copy ? `${p.name} (copy)`.slice(0, 120) : p.name) : "",
    slug: copy ? "" : (p?.slug ?? ""),
    categoryId: p?.categoryId ?? defaultCategory,
    sku: copy ? "" : (p?.sku ?? ""),
    brand: p?.brand ?? "",
    tagline: p?.tagline ?? "",
    description: p?.description ?? "",
    price: paiseToInput(p?.pricePaise),
    mrp: paiseToInput(p?.mrpPaise),
    gstPercent: String((p?.gstBps ?? 1800) / 100),
    initialStock: "0",
    lowStockAt: String(p?.lowStockAt ?? 5),
    ageMin: String(p?.ageMin ?? 3),
    ageMax: p?.ageMax == null ? "" : String(p.ageMax),
    skills: (p?.skills ?? []).join(", "),
    boxContents: (p?.boxContents ?? []).join("\n"),
    safetyNotes: p?.safetyNotes ?? "",
    images: p?.images ?? [],
    weightGrams: p?.weightGrams == null ? "" : String(p.weightGrams),
    isFeatured: copy ? false : (p?.isFeatured ?? false),
    isActive: copy ? false : (p?.isActive ?? false),
  };
}

/** Create (product = null) or edit a store product. Prices are typed in rupees and sent as integer paise. */
export function StoreProductForm({
  product,
  copyFrom = null,
  categories,
}: {
  product: AdminStoreProduct | null;
  /** New product only: prefill from this one. */
  copyFrom?: AdminStoreProduct | null;
  categories: { id: string; name: string; isActive: boolean }[];
}) {
  const router = useRouter();
  const [initial, setInitial] = useState<Draft>(() => fromProduct(product ?? copyFrom, categories.find((c) => c.isActive)?.id ?? "", !product && !!copyFrom));
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<ProductDraftErrors>({});
  const [pending, start] = useTransition();
  const isNew = !product;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    // A field stops shouting as soon as it is edited; the next save checks it again.
    setProblems((p) => (p[k] ? { ...p, [k]: undefined } : p));
  };

  // A copy is unsaved from the start: leaving loses it.
  const dirty = useMemo(() => (!!copyFrom && isNew) || JSON.stringify(d) !== JSON.stringify(initial), [d, initial, copyFrom, isNew]);
  useLeaveConfirm(dirty && !pending);

  const discountNote = draftDiscountNote(d);
  const warnings = goLiveWarnings(d, {
    stock: isNew ? Number(d.initialStock) || 0 : (product?.stock ?? 0),
    categoryHidden: categories.find((c) => c.id === d.categoryId)?.isActive === false,
  });
  const ageMinN = Number(d.ageMin || 0);
  const agePreview =
    !validateProductDraft(d, { isNew }).ageMin && !validateProductDraft(d, { isNew }).ageMax
      ? ageRangeLabel(ageMinN, d.ageMax.trim() ? Number(d.ageMax) : null)
      : null;
  const bad = (k: keyof Draft, id: string) => (problems[k] ? { "aria-invalid": true as const, "aria-describedby": `${id}-err` } : {});

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const found = validateProductDraft(d, { isNew });
    setProblems(found);
    const first = FIELD_IDS.find(([k]) => found[k]);
    if (first || found.images) {
      const n = Object.values(found).filter(Boolean).length;
      setError(n === 1 ? "Fix the field marked in red, then save again." : `Fix the ${n} fields marked in red, then save again.`);
      if (first) document.getElementById(first[1])?.focus();
      return;
    }
    const payload = productDraftPayload(d, { id: product?.id, isNew });
    start(async () => {
      let res: Awaited<ReturnType<typeof saveStoreProduct>>;
      try {
        res = await saveStoreProduct(payload);
      } catch {
        res = { ok: false, error: "Could not reach the server. Your changes are still here: check your connection and save again." };
      }
      if (!res.ok) {
        setError(res.error);
        // Point at the field the server refused.
        if (/SKU/.test(res.error) && !/web address|slug/i.test(res.error)) {
          setProblems({ sku: res.error });
          document.getElementById("sp-sku")?.focus();
        } else if (/web address/i.test(res.error)) {
          setProblems({ slug: res.error });
          document.getElementById("sp-slug")?.focus();
        }
        return;
      }
      toast.success(isNew ? (d.isActive ? "Product added and live" : "Product added. It is hidden until you turn it live.") : "Product saved");
      if (isNew) router.push(`/seller-portal/products/${res.id}`);
      else {
        // What was typed is now what is saved, even if the server tidied nothing.
        setInitial(d);
        router.refresh();
      }
    });
  }

  function cancel() {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    router.push("/seller-portal/products");
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-ink">Basics</legend>
        <Field label="Name" htmlFor="sp-name">
          <Input id="sp-name" required minLength={3} maxLength={120} value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Line-follower robot kit" {...bad("name", "sp-name")} />
          <Problem id="sp-name-err">{problems.name}</Problem>
        </Field>
        <Field label="One-line tagline" htmlFor="sp-tag" hint="Shown under the name on product cards.">
          <Input id="sp-tag" maxLength={140} value={d.tagline} onChange={(e) => set("tagline", e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="sp-cat">
            <Select id="sp-cat" required value={d.categoryId} onChange={(e) => set("categoryId", e.target.value)} {...bad("categoryId", "sp-cat")}>
              <option value="" disabled>Pick a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.isActive ? "" : " (hidden)"}
                </option>
              ))}
            </Select>
            <Problem id="sp-cat-err">{problems.categoryId}</Problem>
          </Field>
          <Field label="Brand" htmlFor="sp-brand" hint="Optional.">
            <Input id="sp-brand" maxLength={80} value={d.brand} onChange={(e) => set("brand", e.target.value)} />
          </Field>
          <Field label="SKU" htmlFor="sp-sku" hint="Letters, numbers, - and _. Must be unique.">
            <Input id="sp-sku" required maxLength={40} autoCapitalize="characters" value={d.sku} onChange={(e) => set("sku", e.target.value.toUpperCase().replace(/\s+/g, "-"))} placeholder="RS-ROBO-001" spellCheck={false} className="font-mono" {...bad("sku", "sp-sku")} />
            <Problem id="sp-sku-err">{problems.sku}</Problem>
          </Field>
          <Field
            label="Web address"
            htmlFor="sp-slug"
            hint={`Leave blank to make one from the name. Page: /app/kids/shop/p/${d.slug || storeSlug(d.name) || "…"}${product && d.slug !== product.slug ? ". Changing it breaks links already shared." : ""}`}
          >
            <Input
              id="sp-slug"
              maxLength={80}
              autoCapitalize="none"
              spellCheck={false}
              value={d.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
              placeholder={storeSlug(d.name) || "line-follower-robot-kit"}
              {...bad("slug", "sp-slug")}
            />
            <Problem id="sp-slug-err">{problems.slug}</Problem>
          </Field>
        </div>
        <Field label="Description" htmlFor="sp-desc">
          <Textarea id="sp-desc" rows={5} maxLength={5000} value={d.description} onChange={(e) => set("description", e.target.value)} />
          <p className="mt-1 text-right text-xs tabular-nums text-muted">{d.description.length} of 5,000</p>
        </Field>
      </fieldset>

      <fieldset className="space-y-4 border-t border-line pt-5">
        <legend className="sr-only">Photos</legend>
        <ProductPhotos values={d.images} max={STORE_MAX_IMAGES} onChange={(urls) => set("images", urls)} error={problems.images} />
      </fieldset>

      <fieldset className="space-y-4 border-t border-line pt-5">
        <legend className="text-base font-semibold text-ink">Price</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Price (₹)" htmlFor="sp-price" hint="What the household pays, GST included.">
            <Input id="sp-price" required inputMode="decimal" value={d.price} onChange={(e) => set("price", e.target.value.replace(/[₹,\s]/g, ""))} className="tabular-nums" {...bad("price", "sp-price")} />
            <Problem id="sp-price-err">{problems.price}</Problem>
          </Field>
          <Field label="MRP (₹)" htmlFor="sp-mrp" hint={discountNote ?? "Optional. Shown struck through when higher."}>
            <Input id="sp-mrp" inputMode="decimal" value={d.mrp} onChange={(e) => set("mrp", e.target.value.replace(/[₹,\s]/g, ""))} className="tabular-nums" {...bad("mrp", "sp-mrp")} />
            <Problem id="sp-mrp-err">{problems.mrp}</Problem>
          </Field>
          <Field label="GST rate" htmlFor="sp-gst">
            <Select id="sp-gst" value={d.gstPercent} onChange={(e) => set("gstPercent", e.target.value)}>
              {GST_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}%
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-line pt-5">
        <legend className="text-base font-semibold text-ink">Stock</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          {isNew && (
            <Field label="Opening stock" htmlFor="sp-stock" hint="Later changes go through Adjust stock.">
              <Input id="sp-stock" inputMode="numeric" type="number" min={0} step={1} value={d.initialStock} onChange={(e) => set("initialStock", e.target.value)} className="tabular-nums" {...bad("initialStock", "sp-stock")} />
            <Problem id="sp-stock-err">{problems.initialStock}</Problem>
            </Field>
          )}
          <Field label="Low-stock alert at" htmlFor="sp-low" hint="Shows as low at this many or fewer. 0 = never.">
            <Input id="sp-low" inputMode="numeric" type="number" min={0} step={1} value={d.lowStockAt} onChange={(e) => set("lowStockAt", e.target.value)} className="tabular-nums" {...bad("lowStockAt", "sp-low")} />
            <Problem id="sp-low-err">{problems.lowStockAt}</Problem>
          </Field>
          <Field label="Weight (grams)" htmlFor="sp-weight" hint="Optional. Used to work out shipping.">
            <Input id="sp-weight" inputMode="numeric" type="number" min={1} step={1} value={d.weightGrams} onChange={(e) => set("weightGrams", e.target.value)} className="tabular-nums" {...bad("weightGrams", "sp-weight")} />
            <Problem id="sp-weight-err">{problems.weightGrams}</Problem>
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-line pt-5">
        <legend className="text-base font-semibold text-ink">For kids</legend>
        <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
          <Field label="Min age" htmlFor="sp-amin">
            <Input id="sp-amin" inputMode="numeric" type="number" min={0} max={18} step={1} value={d.ageMin} onChange={(e) => set("ageMin", e.target.value)} className="tabular-nums" {...bad("ageMin", "sp-amin")} />
            <Problem id="sp-amin-err">{problems.ageMin}</Problem>
          </Field>
          <Field label="Max age" htmlFor="sp-amax" hint={agePreview ? `Blank = no upper limit. Shows as "${agePreview}".` : "Blank = no upper limit."}>
            <Input id="sp-amax" inputMode="numeric" type="number" min={0} max={18} step={1} value={d.ageMax} onChange={(e) => set("ageMax", e.target.value)} className="tabular-nums" {...bad("ageMax", "sp-amax")} />
            <Problem id="sp-amax-err">{problems.ageMax}</Problem>
          </Field>
        </div>
        <Field label="Skills" htmlFor="sp-skills" hint="Comma separated, up to 12. e.g. STEM, Motor skills, Creativity">
          <Input id="sp-skills" value={d.skills} onChange={(e) => set("skills", e.target.value)} {...bad("skills", "sp-skills")} />
          <Problem id="sp-skills-err">{problems.skills}</Problem>
        </Field>
        <Field label="What's in the box" htmlFor="sp-box" hint="One item per line, up to 40.">
          <Textarea id="sp-box" rows={4} value={d.boxContents} onChange={(e) => set("boxContents", e.target.value)} placeholder={"1 chassis\n2 motors\nInstruction booklet"} {...bad("boxContents", "sp-box")} />
          <Problem id="sp-box-err">{problems.boxContents}</Problem>
        </Field>
        <Field label="Safety notes" htmlFor="sp-safety" hint="Choking hazards, adult supervision, battery warnings.">
          <Textarea id="sp-safety" rows={3} maxLength={1000} value={d.safetyNotes} onChange={(e) => set("safetyNotes", e.target.value)} />
        </Field>
      </fieldset>

      <fieldset className="space-y-3 border-t border-line pt-5 sm:max-w-md">
        <legend className="text-base font-semibold text-ink">Visibility</legend>
        <Toggle id="sp-active" label="Live in the store" checked={d.isActive} onChange={(v) => set("isActive", v)} />
        <Toggle id="sp-featured" label="Feature on the store home" checked={d.isFeatured} onChange={(v) => set("isFeatured", v)} />
        {!d.isActive && <p className="text-xs text-muted">Hidden: saved as a draft that only the team can see.</p>}
        {warnings.length > 0 && (
          <div role="status" className="rounded-[10px] bg-butter px-3 py-2 text-sm text-warn">
            <p className="font-semibold">Before this goes live</p>
            <ul className="mt-0.5 list-disc pl-4">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </fieldset>

      <ErrorNote>{error}</ErrorNote>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="submit" disabled={pending || (!isNew && !dirty)} aria-busy={pending} className={buttonClass("primary", "lg")}>
          {pending ? "Saving…" : isNew ? "Add product" : "Save changes"}
        </button>
        <button type="button" disabled={pending} onClick={cancel} className={buttonClass("secondary", "lg")}>
          {dirty ? "Discard changes" : "Back to products"}
        </button>
        <p className="text-sm text-muted" aria-live="polite">
          {pending ? "" : dirty ? "Unsaved changes" : isNew ? "" : "All changes saved"}
        </p>
      </div>
    </form>
  );
}
