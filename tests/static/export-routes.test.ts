import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { Glob } from "bun";

/**
 * CSV export routes are plain GET endpoints that stream whole lists (names,
 * phones, money). This keeps each one behind its surface's auth guard, and
 * makes the guard the first thing the handler does.
 */
const GUARD = /\b(requireAdmin|requireSeller|requireVendorAccess|requireVendorModule)\(/;

const routes = [...new Glob("src/app/**/export/\\[resource\\]/route.ts").scanSync(".")].sort();
const read = (f: string) => readFileSync(f, "utf8");
/** The handler's body: everything from `export async function GET` on. */
const handler = (src: string) => src.slice(src.indexOf("export async function GET"));

describe("CSV export routes", () => {
  it("exist for the three operator surfaces, outside app/api", () => {
    expect(routes).toEqual([
      "src/app/(admin)/admin/(console)/export/[resource]/route.ts",
      "src/app/(app)/merchant-panel/[vendor]/export/[resource]/route.ts",
      "src/app/(seller)/seller-portal/(portal)/export/[resource]/route.ts",
    ]);
    expect(routes.filter((f) => f.includes("/api/"))).toEqual([]);
  });

  it("are GET only", () => {
    for (const f of routes) {
      const verbs = [...read(f).matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((m) => m[1]);
      expect(verbs, f).toEqual(["GET"]);
    }
  });

  it("call an auth guard before reading the resource or any filter", () => {
    for (const f of routes) {
      const body = handler(read(f));
      const guardAt = body.search(GUARD);
      expect(guardAt, `${f}: no auth guard`).toBeGreaterThan(-1);
      for (const later of ["searchParams", "resourceSchema", "ExportResponse("]) {
        const at = body.indexOf(later);
        expect(at, `${f}: ${later} missing`).toBeGreaterThan(-1);
        expect(at, `${f}: ${later} is used before the auth guard`).toBeGreaterThan(guardAt);
      }
    }
  });

  it("admin and seller guards run before any route param is read", () => {
    for (const f of routes.filter((r) => !r.includes("merchant-panel"))) {
      const body = handler(read(f));
      expect(body.indexOf("ctx.params"), f).toBeGreaterThan(body.search(GUARD));
    }
  });

  it("the merchant route reads only the store slug before its guard, and guards with it", () => {
    const body = handler(read(routes.find((r) => r.includes("merchant-panel"))!));
    const guardAt = body.search(GUARD);
    const before = body.slice(body.indexOf("{", body.indexOf(")")), guardAt);
    expect(before.replace(/\s+/g, " ")).toContain("const { vendor: slug, resource: rawResource } = await ctx.params;");
    expect(before).not.toMatch(/searchParams|safeParse|ExportResponse/);
    expect(body).toMatch(/await requireVendorAccess\(slug\)/);
  });

  it("validate the resource against a whitelist and 404 on anything else", () => {
    for (const f of routes) {
      const src = read(f);
      expect(src, f).toMatch(/z\.enum\((ADMIN|SELLER|MERCHANT)_EXPORT_RESOURCES\)/);
      expect(src, f).toMatch(/if \(!resource\.success\) notFound\(\);/);
    }
  });
});

describe("CSV export builders", () => {
  const src = (name: string) => read(`src/features/exports/${name}.ts`);
  /** The exported entry point's body. */
  const entry = (name: string, fn: string) => {
    const s = src(name);
    return s.slice(s.indexOf(`export async function ${fn}`));
  };

  it("are server-only and guard themselves again", () => {
    for (const name of ["admin", "seller", "merchant", "shared"]) expect(src(name), name).toMatch(/^import "server-only";/);
    expect(entry("admin", "adminExportResponse")).toMatch(/await requireAdmin\(\);/);
    expect(entry("seller", "sellerExportResponse")).toMatch(/await requireSeller\(\);/);
    expect(entry("merchant", "merchantExportResponse")).toMatch(/await requireVendorModule\(slug, module, roles\);/);
  });

  it("no guarded query runs inside a one-shot loader (the session cannot be read while streaming)", () => {
    for (const name of ["admin", "seller", "merchant"]) {
      const loaders = [...src(name).matchAll(/oneShot\(([^\n]*)/g)].map((m) => m[1]!);
      for (const l of loaders) expect(l, `${name}: ${l}`).toMatch(/^async \(\) => rows\)/);
    }
  });

  it("merchant exports take vendorId only from the access check", () => {
    const body = entry("merchant", "merchantExportResponse");
    expect(body).toMatch(/BUILDERS\[resource\]\(getDb\(\), access\.vendorId,/);
    // No filter may name a vendor: the URL can never widen an export to another store.
    expect(src("merchant")).not.toMatch(/sp\.get\(|vendorId: (searchText|z\.)|vendor: (searchText|z\.)/);
  });

  it("every merchant query is pinned to that vendorId", () => {
    const s = src("merchant");
    const builders = s.slice(s.indexOf("const BUILDERS"), s.indexOf("export async function merchantExportResponse"));
    const blocks = builders.split(/\n  (?="?[a-z-]+"?\(db, vendorId)/).slice(1);
    expect(blocks.length).toBe(13);
    for (const b of blocks) expect(b, b.slice(0, 40)).toMatch(/eq\(\w+\.vendorId, vendorId\)/);
  });

  it("money exports are owner-only and drivers export nothing", () => {
    const s = src("merchant");
    const access = s.slice(s.indexOf("export const MERCHANT_EXPORT_ACCESS"), s.indexOf("};", s.indexOf("export const MERCHANT_EXPORT_ACCESS")));
    for (const money of ["bills", "ledger", "payments", "payouts"]) expect(access, money).toMatch(new RegExp(`\\b${money}: \\{ module: "\\w+", roles: OWNER \\}`));
    expect(s).toMatch(/const OWNER: Role\[\] = \["owner"\];/);
    expect(s).toMatch(/const TEAM: Role\[\] = \["owner", "staff"\];/);
    expect(access).not.toMatch(/driver/);
  });
});
