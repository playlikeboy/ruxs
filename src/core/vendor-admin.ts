/**
 * Pure rules for the admin vendor area: detail-page tabs, list sorting and
 * store URL suggestions. No db, next or react imports.
 */

export const VENDOR_TABS = ["overview", "catalogue", "orders", "households", "billing", "team", "profile", "reviews", "activity", "edit", "danger"] as const;
export type VendorTab = (typeof VENDOR_TABS)[number];

/** `?tab=` from the URL; anything unknown opens Overview. */
export function parseVendorTab(raw: string | undefined | null): VendorTab {
  return (VENDOR_TABS as readonly string[]).includes(raw ?? "") ? (raw as VendorTab) : "overview";
}

export const VENDOR_SORTS = ["newest", "oldest", "name", "name_desc"] as const;
export type VendorSort = (typeof VENDOR_SORTS)[number];

export function parseVendorSort(raw: string | undefined | null): VendorSort {
  return (VENDOR_SORTS as readonly string[]).includes(raw ?? "") ? (raw as VendorSort) : "newest";
}

/** A page number from the URL, kept inside 1..totalPages so a stale link never shows an empty page. */
export function clampPage(raw: string | number | undefined | null, totalPages: number): number {
  const n = typeof raw === "number" ? raw : parseInt(raw ?? "1", 10);
  const page = Number.isFinite(n) ? Math.floor(n) : 1;
  return Math.min(Math.max(1, page), Math.max(1, Math.floor(totalPages) || 1));
}

/** Lower-case, hyphenated, at most 40 characters: the shape createVendorSchema accepts. */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/**
 * The first free store URL built from `base`: base, base-area, base-2, base-3…
 * `taken` holds the slugs already in use. Returns "" when base has no usable characters.
 */
export function suggestSlug(base: string, taken: Iterable<string>, area?: string): string {
  const used = new Set(taken);
  const root = slugify(base);
  if (root.length < 3) return "";
  if (!used.has(root)) return root;
  const withArea = area ? slugify(`${root.slice(0, 40 - slugify(area).length - 1)}-${area}`) : "";
  if (withArea && withArea !== root && !used.has(withArea)) return withArea;
  for (let n = 2; n < 1000; n++) {
    const suffix = `-${n}`;
    const candidate = root.slice(0, 40 - suffix.length).replace(/-+$/g, "") + suffix;
    if (!used.has(candidate)) return candidate;
  }
  return "";
}

/** +919876543210 from 98765 43210, 098765 43210, 91 98765 43210 or +91 98765 43210; null when it is not an Indian mobile. */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "").replace(/^0+(?=\d{10}$)/, "").replace(/^91(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? "+91" + digits : null;
}

/** Words an admin sees for an audit action such as "vendor.suspend". */
const ACTION_LABELS: Record<string, string> = {
  "vendor.create": "Store created",
  "vendor.update": "Details edited",
  "vendor.approve": "Approved",
  "vendor.suspend": "Suspended",
  "vendor.reactivate": "Reactivated",
  "vendor.pending": "Moved back to pending",
  "vendor.pause_orders": "Orders paused",
  "vendor.resume_orders": "Orders resumed",
  "vendor.delete": "Store deleted",
  "vendor.archive": "Archived (suspended and paused)",
  "vendor.credentials_reset": "Login password reset",
  "vendor.login_id_change": "Login ID changed",
  "vendor.note": "Note",
  "vendor.profile_update": "Type profile edited",
  "vendor.member_add": "Team member added",
  "vendor.member_invite": "Team member invited",
  "vendor.invite_cancel": "Invite withdrawn",
  "vendor.member_remove": "Team member removed",
  "vendor.member_role": "Team role changed",
  "vendor.ownership_transfer": "Ownership transferred",
  "vendor.item_update": "Catalogue item edited",
  "vendor.item_archive": "Catalogue item archived",
  "vendor.item_restore": "Catalogue item restored",
  "application.status": "Application status changed",
  "application.note": "Application note saved",
};

export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action.replace(/^[a-z]+\./, "").replace(/_/g, " ");
}

/**
 * May an existing sign-in be put on a store's team straight away? Only when it
 * has verified the email it was found by: an unverified account proves nothing
 * about who owns the address, so it must go through an invite instead.
 */
export function canAddDirectly(user: { primaryEmailVerified?: boolean | null }): boolean {
  return user.primaryEmailVerified === true;
}
