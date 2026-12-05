import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { Glob } from "bun";

/**
 * Route handlers are plain HTTP endpoints: no layout guards them and a GET is
 * reachable from any link or <img>. This keeps every handler behind an auth
 * check, keeps GET handlers read-only, and keeps admin actions guard-first.
 */
const read = (f: string) => readFileSync(f, "utf8");
const routes = [...new Glob("src/app/**/route.{ts,tsx}").scanSync(".")].sort();

const SESSION_GUARD = /\bawait (requireAdmin|requireSeller|requireVendorAccess|requireVendorModule|requireUser)\(/;

/** Machine endpoints under app/api and what proves the caller, instead of a session. */
const API_AUTH: Record<string, RegExp> = {
  "src/app/api/cron/tick/route.ts": /timingSafeEqual[\s\S]*CRON_SECRET/,
  "src/app/api/webhooks/razorpay/route.ts": /verifyWebhookSignature\(/,
};
/** Deliberately public: no database, no secrets. */
const PUBLIC_ROUTES = new Set(["src/app/api/health/route.ts"]);

const verbs = (src: string) => [...src.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]!);

describe("route handlers", () => {
  it("are all known to this test", () => {
    expect(routes.length).toBeGreaterThan(5);
    for (const f of routes.filter((r) => r.includes("/api/"))) {
      expect(f in API_AUTH || PUBLIC_ROUTES.has(f), `${f}: new app/api route. Add how it authenticates to API_AUTH`).toBe(true);
    }
  });

  it("app/api routes verify their caller", () => {
    for (const [f, proof] of Object.entries(API_AUTH)) expect(read(f), f).toMatch(proof);
  });

  it("every route outside app/api is GET only and calls a session guard before reading the request", () => {
    const pages = routes.filter((r) => !r.includes("/api/"));
    expect(pages.length).toBeGreaterThanOrEqual(6);
    for (const f of pages) {
      const src = read(f);
      expect(verbs(src), f).toEqual(["GET"]);
      const body = src.slice(src.indexOf("export async function GET"));
      const guardAt = body.search(SESSION_GUARD);
      expect(guardAt, `${f}: no auth guard`).toBeGreaterThan(-1);
      for (const input of ["searchParams", "request.url", "request.json", "request.formData", "request.text"]) {
        const at = body.indexOf(input);
        if (at !== -1) expect(at, `${f}: ${input} is read before the auth guard`).toBeGreaterThan(guardAt);
      }
    }
  });

  it("GET handlers never write", () => {
    for (const f of routes) {
      const src = read(f);
      if (!verbs(src).includes("GET")) continue;
      expect(src, `${f}: a GET handler must not mutate (CSRF)`).not.toMatch(/\.(insert|update|delete)\(|revalidatePath\(|from ["'][^"']*\/actions["']/);
    }
  });

  it("merchant routes take the store only from the URL slug they guard with", () => {
    for (const f of routes.filter((r) => r.includes("merchant-panel"))) {
      const src = read(f);
      expect(src, f).toMatch(/await requireVendor(Access|Module)\(slug[,)]/);
      expect(src, `${f}: vendorId must come from the access check`).not.toMatch(/searchParams\.get\(["']vendor(Id)?["']\)|sp\.vendor(Id)?\b/);
    }
  });

  it("downloads are never cached or sniffed", () => {
    const helper = read("src/lib/csv-export.ts");
    expect(helper).toMatch(/"Cache-Control": "no-store"/);
    expect(helper).toMatch(/"X-Content-Type-Options": "nosniff"/);
    // The file name is built from a sanitised stem, never raw input.
    expect(helper).toMatch(/filename="\$\{csvFilename\(/);
  });
});

/**
 * Admin and seller-portal actions need no input to authenticate, so the guard
 * comes first: a signed-out caller learns nothing from validation messages and
 * no input is touched before the session is known.
 */
describe("admin server actions", () => {
  /** Being edited by another workstream; move the guard up there and delete these lines. */
  const PENDING = new Set<string>([]);

  const files = [...new Glob("src/**/*.{ts,tsx}").scanSync(".")].filter((f) => /^\s*["']use server["']/.test(read(f)) && !PENDING.has(f));

  function exportedFunctions(src: string) {
    const re = /export\s+async\s+function\s+(\w+)/g;
    const out: { name: string; body: string }[] = [];
    for (let m = re.exec(src); m; m = re.exec(src)) {
      const close = /\n\}\r?(\n|$)/g;
      close.lastIndex = m.index;
      out.push({ name: m[1]!, body: src.slice(m.index, close.exec(src)?.index ?? src.length) });
    }
    return out;
  }

  it("call requireAdmin() before parsing their input", () => {
    const late = files.flatMap((f) =>
      exportedFunctions(read(f))
        .filter((fn) => {
          const guard = fn.body.indexOf("requireAdmin(");
          const parse = fn.body.search(/\.(safeParse|parse)\(/);
          return guard !== -1 && parse !== -1 && parse < guard;
        })
        .map((fn) => `${f}#${fn.name}`)
    );
    expect(late).toEqual([]);
  });

  it("destructive vendor actions re-check the typed confirmation on the server", () => {
    const schemas = read("src/features/admin/vendor-schemas.ts");
    expect(schemas).toMatch(/confirm: z\.literal\("DELETE"/);
    const actions = read("src/features/admin/actions.ts");
    expect(actions).toMatch(/nameMatches\(parsed\.data\.confirmName, vendor\.name\)/);
    expect(read("src/features/admin/vendor-actions.ts")).toMatch(/nameMatches\(confirmName, vendor\.name\)/);
  });

  it("a team member is added directly only when their email is verified", () => {
    expect(read("src/features/admin/vendor-actions.ts")).toMatch(/match && canAddDirectly\(match\) \? match : null/);
  });
});
