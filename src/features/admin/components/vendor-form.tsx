"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AppIcon, UiIcon } from "@/components/ui/app-icon";
import { buttonClass } from "@/components/ui/button";
import { normalizeIndianMobile, slugify } from "@/core/vendor-admin";
import { adminCreateVendor, type Credentials } from "@/features/admin/actions";
import { adminCheckNewVendor, adminSaveVendorDetails } from "@/features/admin/vendor-actions";
import { CredentialsView } from "./credentials-panel";
import { LocationPicker } from "@/features/platform/components/location-picker";
import { VendorTypePicker } from "./vendor-type-picker";
import type { OnboardCategory, VendorFormValues } from "./vendor-form-values";

// 16px text: iOS zooms the page on anything smaller.
const input = "mt-1 min-h-11 w-full rounded-control border border-line bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-bad disabled:bg-bg disabled:text-muted";
const labelCls = "block text-xs font-medium text-ink";
const hintCls = "mt-1 block text-xs text-muted";

type Errors = Partial<Record<keyof VendorFormValues, string>>;

/** A number typed into a field: null when it is not a plain non-negative number. */
function numberIn(v: string, { empty = 0 }: { empty?: number | null } = {}): number | null {
  const t = v.replace(/[₹,%\s]/g, "");
  if (t === "") return empty;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The same rules as the server schemas, checked first so every wrong field is marked at once. */
function validate(f: VendorFormValues, isNew: boolean, booking: boolean): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = "Enter the business name (at least 2 characters)";
  if (isNew) {
    if (f.slug.length < 3) e.slug = "Store URL must be at least 3 characters";
    else if (!SLUG.test(f.slug)) e.slug = "Use lowercase letters, numbers and single hyphens";
  }
  if (!normalizeIndianMobile(f.phone)) e.phone = "Enter a 10-digit Indian mobile number";
  if (f.upiVpa.trim() !== "" && !/^[\w.-]{2,}@[a-z]{2,}$/i.test(f.upiVpa.trim())) e.upiVpa = "Use a UPI ID like name@upi, or leave it empty";
  if (f.area.trim().length < 2) e.area = "Enter the area";
  if (f.city.trim().length < 2) e.city = "Enter the city";
  const lat = f.latitude.trim();
  const lng = f.longitude.trim();
  if ((lat === "") !== (lng === "")) e.latitude = "Enter both latitude and longitude, or neither";
  else if (lat !== "" && (!Number.isFinite(Number(lat)) || Math.abs(Number(lat)) > 90 || !Number.isFinite(Number(lng)) || Math.abs(Number(lng)) > 180)) e.latitude = "That pin is not a valid location";
  const radius = numberIn(f.serviceRadiusKm, { empty: null });
  if (radius === null || !Number.isInteger(radius) || radius < 1 || radius > 50) e.serviceRadiusKm = "Use a whole number from 1 to 50";
  const fee = numberIn(f.deliveryFeeRupees);
  if (fee === null || fee > 1000) e.deliveryFeeRupees = "Use an amount from 0 to 1000";
  const min = numberIn(f.minOrderRupees);
  if (!booking && (min === null || min > 10000)) e.minOrderRupees = "Use an amount from 0 to 10000";
  const commission = numberIn(f.commissionPercent);
  if (commission === null || commission > 50) e.commissionPercent = "Use a percentage from 0 to 50";
  if (!isNew) {
    const gst = numberIn(f.gstPercent);
    if (gst === null || gst > 28) e.gstPercent = "Use a percentage from 0 to 28";
    const discount = numberIn(f.discountPercent);
    if (discount === null || discount > 90) e.discountPercent = "Use a percentage from 0 to 90";
    const notice = numberIn(f.bookingNoticeMinutes);
    if (notice === null || !Number.isInteger(notice) || notice > 10080) e.bookingNoticeMinutes = "Use whole minutes, up to 10080 (7 days)";
    const cutoff = numberIn(f.cancelCutoffHours);
    if (cutoff === null || !Number.isInteger(cutoff) || cutoff > 168) e.cancelCutoffHours = "Use whole hours, up to 168 (7 days)";
    const cover = f.coverUrl.trim();
    if (cover !== "" && !/^https:\/\/\S+$/i.test(cover) && !(cover.startsWith("/") && !cover.startsWith("//"))) e.coverUrl = "Use an https:// link";
  }
  return e;
}

function FieldError({ k, errors }: { k: keyof VendorFormValues; errors: Errors }) {
  return errors[k] ? (
    <span id={`err-${k}`} role="alert" className="mt-1 block text-xs font-medium text-bad">
      {errors[k]}
    </span>
  ) : null;
}

export function VendorForm({ initial, categories = [] }: { initial: VendorFormValues; categories?: OnboardCategory[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const isNew = !initial.vendorId;
  const [f, setF] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [pending, startTransition] = useTransition();
  const [created, setCreated] = useState<{ vendorId: string; credentials: Credentials | null; warning: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [slugCheck, setSlugCheck] = useState<{ slug: string; taken: boolean; suggestion: string } | null>(null);
  const [phoneMatches, setPhoneMatches] = useState<{ id: string; name: string; status: string }[]>([]);
  const [, startCheck] = useTransition();

  const set = (k: keyof VendorFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = e.target.value;
    setF((prev) => ({ ...prev, [k]: value, ...(k === "name" && !slugTouched ? { slug: slugify(value) } : {}) }));
    // Typing the name also rewrites the store URL, so its error goes with it.
    const autoSlug = k === "name" && !slugTouched;
    if (errors[k] || (autoSlug && errors.slug)) setErrors((prev) => ({ ...prev, [k]: undefined, ...(autoSlug ? { slug: undefined } : {}) }));
  };

  /** New stores only: is the store URL free, and is this phone already on another store? */
  const check = (next: Partial<VendorFormValues> = {}) => {
    if (!isNew) return;
    const v = { ...f, ...next };
    if (v.slug.length < 3 && !normalizeIndianMobile(v.phone)) return;
    startCheck(async () => {
      const res = await adminCheckNewVendor({ slug: v.slug, name: v.name, area: v.area, phone: v.phone });
      if (!res.ok) return;
      setSlugCheck(v.slug.length >= 3 ? { slug: v.slug, taken: res.slugTaken, suggestion: res.suggestion } : null);
      setPhoneMatches(res.phoneMatches);
    });
  };

  if (created) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <UiIcon name="check" className="h-6 w-6 text-good" />
          <h2 className="text-lg font-semibold text-ink">{f.name} is live</h2>
        </div>
        {created.credentials ? (
          <CredentialsView credentials={created.credentials} storeName={f.name} />
        ) : (
          <p role="alert" className="rounded-[12px] bg-butter p-3 text-sm text-warn">
            Store created, but the login could not be generated: {created.warning}. Open the vendor and generate it under Team &amp; login.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Link href={`/admin/vendors/${created.vendorId}${created.credentials ? "" : "?tab=team"}`} className={buttonClass("dark", "md")}>
            Open vendor
          </Link>
          <Link href="/admin/vendors/new" className={buttonClass("secondary", "md")}>
            Add another
          </Link>
          <Link href="/admin/vendors" className={buttonClass("secondary", "md")}>
            Back to list
          </Link>
        </div>
      </div>
    );
  }

  const appQuery = f.applicationId ? `?application=${f.applicationId}` : "";

  // Step 1 for a new vendor: what kind of business is joining? Each type has its own URL.
  if (isNew && !f.categoryId) {
    return <VendorTypePicker categories={categories} onPick={(c) => router.push(`/admin/vendors/new/${c.id}${appQuery}`)} />;
  }
  const chosen = categories.find((c) => c.id === f.categoryId);
  // An application prefill sets only the category, so read fulfilment from it when known.
  const booking = isNew && chosen ? chosen.fulfilment === "booking" : f.businessType === "booking";

  const kids = f.categoryId === "kids" || f.categoryId.startsWith("kids_");

  /** aria wiring + the message under one field. */
  const fieldProps = (k: keyof VendorFormValues) => ({ "aria-invalid": errors[k] ? (true as const) : undefined, "aria-describedby": errors[k] ? `err-${k}` : undefined });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(f, isNew, booking);
    setErrors(found);
    const firstBad = Object.keys(found)[0];
    if (firstBad) {
      setError(`Fix ${Object.keys(found).length === 1 ? "the marked field" : `the ${Object.keys(found).length} marked fields`} and try again.`);
      formRef.current?.querySelector<HTMLElement>(`[name="${firstBad}"]`)?.focus();
      return;
    }
    setError(null);
    const num = (v: string) => numberIn(v) ?? 0;
    const details = {
      name: f.name,
      phone: normalizeIndianMobile(f.phone) ?? f.phone.trim(),
      upiVpa: f.upiVpa.trim(),
      city: f.city,
      area: f.area,
      description: f.description,
      latitude: f.latitude.trim() === "" ? null : Number(f.latitude),
      longitude: f.longitude.trim() === "" ? null : Number(f.longitude),
      serviceRadiusKm: Math.round(num(f.serviceRadiusKm)),
      deliveryFeeRupees: num(f.deliveryFeeRupees),
      minOrderRupees: num(f.minOrderRupees),
      commissionPercent: num(f.commissionPercent),
      mapsUrl: f.mapsUrl,
    };
    startTransition(async () => {
      if (isNew) {
        const res = await adminCreateVendor({ ...details, slug: f.slug, categoryId: f.categoryId, applicationId: f.applicationId });
        if (res.ok) setCreated(res);
        else if ("field" in res && res.field === "slug") {
          setErrors({ slug: res.error });
          setSlugCheck({ slug: f.slug, taken: true, suggestion: res.suggestion });
          setError("That store URL is already used.");
          formRef.current?.querySelector<HTMLElement>('[name="slug"]')?.focus();
        } else setError(res.error);
      } else {
        const res = await adminSaveVendorDetails({
          ...details,
          vendorId: f.vendorId,
          plan: f.plan,
          acceptingOrders: f.acceptingOrders,
          categoryId: f.categoryId,
          gstPercent: num(f.gstPercent),
          pricesIncludeGst: f.pricesIncludeGst,
          discountPercent: num(f.discountPercent),
          bookingNoticeMinutes: Math.round(num(f.bookingNoticeMinutes)),
          cancelCutoffHours: Math.round(num(f.cancelCutoffHours)),
          coverUrl: f.coverUrl.trim(),
        });
        if (!res.ok) setError(res.error);
        else {
          toast.success(res.changed === 0 ? "Nothing to save: no field changed" : `Saved ${res.changed} ${res.changed === 1 ? "change" : "changes"}`);
          router.refresh();
        }
      }
    });
  };

  const slugState = slugCheck && slugCheck.slug === f.slug ? slugCheck : null;

  return (
    <form ref={formRef} noValidate className="space-y-6" onSubmit={submit}>
      {isNew && (
        <div className="flex items-center gap-3 rounded-[12px] border border-line bg-bg p-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]" style={{ backgroundColor: chosen?.tint }}>
            <AppIcon name={f.categoryId} className="h-5 w-5 text-ink" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{chosen?.label ?? f.categoryId}</span>
            <span className="block text-xs text-muted">{booking ? "Bookable sessions" : "Delivery store"}</span>
          </span>
          <Link href={`/admin/vendors/new${appQuery}`} className={buttonClass("secondary", "sm")}>
            Change type
          </Link>
        </div>
      )}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-base font-semibold text-ink">Business</legend>
        <label className={labelCls}>
          Business name
          <input name="name" required autoFocus={isNew} maxLength={80} className={input} value={f.name} onChange={set("name")} onBlur={() => check()} {...fieldProps("name")} />
          <FieldError k="name" errors={errors} />
        </label>
        <label className={labelCls}>
          {isNew ? "Store URL / login ID" : "Store URL"}
          <input
            name="slug"
            required
            disabled={!isNew}
            maxLength={40}
            autoCapitalize="none"
            spellCheck={false}
            className={input + " font-mono"}
            value={f.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug")(e);
            }}
            onBlur={() => check()}
            {...fieldProps("slug")}
          />
          <FieldError k="slug" errors={errors} />
          {isNew && slugState?.taken && slugState.suggestion && (
            <button
              type="button"
              onClick={() => {
                setSlugTouched(true);
                setF((prev) => ({ ...prev, slug: slugState.suggestion }));
                setErrors((prev) => ({ ...prev, slug: undefined }));
                setError(null);
                check({ slug: slugState.suggestion });
              }}
              className="mt-1 inline-flex min-h-11 items-center rounded-control text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Use {slugState.suggestion}
            </button>
          )}
          {isNew && slugState && !slugState.taken && !errors.slug && <span className="mt-1 block text-xs font-medium text-good">This store URL is free.</span>}
          {isNew && slugState?.taken && !errors.slug && (
            <span role="alert" className="mt-1 block text-xs font-medium text-bad">
              That store URL is already used.
            </span>
          )}
          <span className={hintCls + " break-all"}>
            ruxs.in/app/store/{f.slug || "…"}
            {!isNew && " · fixed after creation"}
          </span>
        </label>
        <label className={labelCls}>
          Mobile number
          <input name="phone" required type="tel" inputMode="tel" autoComplete="off" className={input + " font-mono"} value={f.phone} onChange={set("phone")} onBlur={() => check()} placeholder="98765 43210" {...fieldProps("phone")} />
          <FieldError k="phone" errors={errors} />
          <span className={hintCls}>10 digits; +91 is added for you. Households never see it.</span>
          {isNew && phoneMatches.length > 0 && (
            <span className="mt-1 block rounded-[10px] bg-butter px-2.5 py-2 text-xs text-warn">
              This number is already on {phoneMatches.map((m) => `${m.name} (${m.status})`).join(", ")}. Create another store only if it is a separate business.
            </span>
          )}
        </label>
        <label className={labelCls}>
          Payout UPI ID <span className="font-normal text-muted">(optional)</span>
          <input name="upiVpa" autoCapitalize="none" spellCheck={false} className={input + " font-mono"} value={f.upiVpa} onChange={set("upiVpa")} placeholder="name@upi" {...fieldProps("upiVpa")} />
          <FieldError k="upiVpa" errors={errors} />
          <span className={hintCls}>The owner can add it later in Settings. Payouts need it.</span>
        </label>
        <label className={labelCls + " sm:col-span-2"}>
          {booking ? "About the provider" : "About the store"}
          <textarea name="description" rows={3} className={input} value={f.description} onChange={set("description")} maxLength={400} />
          <span className={hintCls + " tabular-nums"}>{f.description.length}/400</span>
        </label>
        {!isNew && categories.length > 1 && (
          <label className={labelCls}>
            Category
            <select name="categoryId" className={input} value={f.categoryId} onChange={set("categoryId")}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <span className={hintCls}>Only categories of this store&apos;s type. The type itself is fixed.</span>
          </label>
        )}
        {!isNew && (
          <label className={labelCls + (categories.length > 1 ? "" : " sm:col-span-2")}>
            Cover image link <span className="font-normal text-muted">(optional)</span>
            <input name="coverUrl" type="url" inputMode="url" className={input} value={f.coverUrl} onChange={set("coverUrl")} placeholder="https://…" {...fieldProps("coverUrl")} />
            <FieldError k="coverUrl" errors={errors} />
          </label>
        )}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-base font-semibold text-ink">{booking ? "Location & home visits" : "Location & delivery"}</legend>
        <label className={labelCls}>
          Area
          <input name="area" required maxLength={80} className={input} value={f.area} onChange={set("area")} placeholder="Lalpur" {...fieldProps("area")} />
          <FieldError k="area" errors={errors} />
        </label>
        <label className={labelCls}>
          City
          <input name="city" required maxLength={60} className={input} value={f.city} onChange={set("city")} placeholder="Ranchi" {...fieldProps("city")} />
          <FieldError k="city" errors={errors} />
        </label>
        <div className="sm:col-span-2">
          <LocationPicker
            value={{ latitude: f.latitude, longitude: f.longitude, mapsUrl: f.mapsUrl }}
            onChange={(v) => {
              setF((prev) => ({ ...prev, latitude: v.latitude, longitude: v.longitude, mapsUrl: v.mapsUrl }));
              if (errors.latitude) setErrors((prev) => ({ ...prev, latitude: undefined }));
            }}
          />
          <FieldError k="latitude" errors={errors} />
          {f.latitude.trim() === "" && <span className={hintCls}>Without a pin the store is not shown in distance-based discovery.</span>}
        </div>
        <label className={labelCls}>
          {booking ? "Home-visit radius (km)" : "Delivery radius (km)"}
          <input name="serviceRadiusKm" className={input + " tabular-nums"} inputMode="numeric" value={f.serviceRadiusKm} onChange={set("serviceRadiusKm")} {...fieldProps("serviceRadiusKm")} />
          <FieldError k="serviceRadiusKm" errors={errors} />
        </label>
        <label className={labelCls}>
          {booking ? "Visit fee (₹)" : "Delivery fee (₹)"}
          <input name="deliveryFeeRupees" className={input + " tabular-nums"} inputMode="decimal" value={f.deliveryFeeRupees} onChange={set("deliveryFeeRupees")} {...fieldProps("deliveryFeeRupees")} />
          <FieldError k="deliveryFeeRupees" errors={errors} />
        </label>
        {!booking && (
          <label className={labelCls}>
            Minimum order (₹)
            <input name="minOrderRupees" className={input + " tabular-nums"} inputMode="decimal" value={f.minOrderRupees} onChange={set("minOrderRupees")} {...fieldProps("minOrderRupees")} />
            <FieldError k="minOrderRupees" errors={errors} />
          </label>
        )}
        {booking && !isNew && (
          <>
            <label className={labelCls}>
              Booking notice (minutes)
              <input name="bookingNoticeMinutes" className={input + " tabular-nums"} inputMode="numeric" value={f.bookingNoticeMinutes} onChange={set("bookingNoticeMinutes")} {...fieldProps("bookingNoticeMinutes")} />
              <FieldError k="bookingNoticeMinutes" errors={errors} />
              <span className={hintCls}>How far ahead a session must be booked.</span>
            </label>
            <label className={labelCls}>
              Cancellation cut-off (hours)
              <input name="cancelCutoffHours" className={input + " tabular-nums"} inputMode="numeric" value={f.cancelCutoffHours} onChange={set("cancelCutoffHours")} {...fieldProps("cancelCutoffHours")} />
              <FieldError k="cancelCutoffHours" errors={errors} />
              <span className={hintCls}>Households can cancel free until this long before the session.</span>
            </label>
          </>
        )}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-base font-semibold text-ink">Fees &amp; pricing</legend>
        <label className={labelCls}>
          RUXs fee on online payments (%)
          <input name="commissionPercent" className={input + " tabular-nums"} inputMode="decimal" value={f.commissionPercent} onChange={set("commissionPercent")} {...fieldProps("commissionPercent")} />
          <FieldError k="commissionPercent" errors={errors} />
          <span className={hintCls}>0 to 50. Taken from settled online payments before payout.</span>
        </label>
        {!isNew && (
          <>
            <label className={labelCls}>
              GST rate (%)
              <input name="gstPercent" className={input + " tabular-nums"} inputMode="decimal" value={f.gstPercent} onChange={set("gstPercent")} {...fieldProps("gstPercent")} />
              <FieldError k="gstPercent" errors={errors} />
              <span className={hintCls}>0 when the store is not GST registered.</span>
            </label>
            <label className={labelCls}>
              Store-wide discount on app orders (%)
              <input name="discountPercent" className={input + " tabular-nums"} inputMode="decimal" value={f.discountPercent} onChange={set("discountPercent")} {...fieldProps("discountPercent")} />
              <FieldError k="discountPercent" errors={errors} />
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end text-sm font-medium text-ink">
              <input type="checkbox" checked={f.pricesIncludeGst} onChange={(e) => setF({ ...f, pricesIncludeGst: e.target.checked })} className="h-4 w-4 accent-accent" />
              Listed prices already include GST
            </label>
          </>
        )}
      </fieldset>

      {!isNew && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-base font-semibold text-ink">Plan &amp; availability</legend>
          <label className={labelCls}>
            Plan
            <select name="plan" className={input} value={f.plan} onChange={set("plan")}>
              <option value="free">Free</option>
              <option value="starter">Starter</option>
              <option value="pro">Pro</option>
            </select>
          </label>
          {/* The flag gates app orders and kids bookings; other session bookings do not read it. */}
          {(!booking || kids) && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end text-sm font-medium text-ink">
              <input type="checkbox" checked={f.acceptingOrders} onChange={(e) => setF({ ...f, acceptingOrders: e.target.checked })} className="h-4 w-4 accent-accent" />
              {booking ? "Taking new bookings" : "Taking one-time orders"}
            </label>
          )}
        </fieldset>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-line bg-surface px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:p-0">
        {error && (
          <p role="alert" className="rounded-[12px] border border-bad/20 bg-bad/5 px-3 py-2 text-sm font-medium text-bad">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className={buttonClass("primary", "lg", "w-full sm:w-auto sm:px-8")}>
          {pending ? "Saving…" : isNew ? "Create vendor & generate login" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
