/**
 * Signed-in screenshots of every household route under src/app/(shop)/app/**.
 *
 *   scripts/qa/dev.sh                                  # QA dev server on :3100 (QA DB)
 *   bun scripts/qa/screens.ts --out before             # all routes
 *   bun scripts/qa/screens.ts --out after --only kids/shop,cart
 *
 * Flags:
 *   --out <name>      folder under .qa/screens/ (default: a timestamp)
 *   --only <a,b>      only routes whose path contains one of these substrings ("/app" alone matches only /app)
 *   --base <url>      server (default http://localhost:3100)
 *   --signed-out      skip the Hexclave session (screens will show the sign-in redirect)
 *
 * Output per route: <name>.png (390x844 viewport), <name>.full.png (full page),
 * plus <name>.desktop.png (1280 wide) for /app and /app/kids, and manifest.json.
 * Exits 1 if any route failed (HTTP >= 400, redirect to /sign-in, error overlay, unresolved param).
 */
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import { mintQaSession, projectId, QA_DIR } from "./hexclave";
import { assertLocalDb, QA_DB } from "./seed-qa";

const ROOT = path.resolve(import.meta.dir, "../..");
const APP_DIR = path.join(ROOT, "src/app/(shop)/app");
const DESKTOP_ROUTES = new Set(["/app", "/app/kids"]);

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(n);
const opt = (n: string) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : undefined;
};
const BASE = (opt("--base") ?? "http://localhost:3100").replace(/\/$/, "");
const OUT_NAME = opt("--out") ?? new Date().toISOString().replace(/[:.]/g, "-");
const ONLY = (opt("--only") ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const OUT = path.join(QA_DIR, "screens", OUT_NAME);

/** Route patterns from the file system, e.g. "/app/kids/shop/p/[slug]". Route groups are dropped. */
function discoverRoutes(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name === "page.tsx") {
        const rel = path.relative(APP_DIR, dir).split(path.sep).filter((seg) => seg && !/^\(.*\)$/.test(seg));
        out.push("/" + ["app", ...rel].join("/"));
      }
    }
  };
  walk(APP_DIR);
  return out.sort();
}

/** Real ids and slugs from the QA DB for each dynamic segment, keyed by route pattern. */
async function resolveParams(): Promise<Record<string, Record<string, string>>> {
  assertLocalDb(QA_DB);
  const pool = new Pool({ connectionString: QA_DB });
  const q = async (sql: string, params: unknown[] = []) => {
    const { rows } = await pool.query<{ v: string }>(sql, params);
    return rows[0]?.v;
  };
  const qid = (key: string) => q(`select md5('ruxs-qa:' || $1)::uuid::text as v`, [key]);
  try {
    const fitness = "fitwithankit-ranchi";
    const kitchen = "maa-annapurna-rasoi-ranchi";
    const map: Record<string, Record<string, string | undefined>> = {
      "/app/category/[kind]": { kind: "tiffin" },
      "/app/store/[slug]": { slug: kitchen },
      "/app/store/[slug]/book/[serviceId]": {
        slug: fitness,
        serviceId: await q(`select s.id as v from services s join vendors v on v.id = s.vendor_id where v.slug = $1 and s.is_active order by s.price_paise limit 1`, [fitness]),
      },
      "/app/store/[slug]/subscribe/[productId]": {
        slug: kitchen,
        productId: await q(`select p.id as v from products p join vendors v on v.id = p.vendor_id where v.slug = $1 and p.allow_subscription order by p.name limit 1`, [kitchen]),
      },
      "/app/orders/[id]": { id: await qid("shop:1") },
      "/app/bookings/[id]": { id: await qid("bk:1") },
      "/app/kids/providers/[slug]": { slug: "robosparks-kids-stem-ranchi" },
      "/app/kids/services/[id]": { id: await q(`select id as v from kids_services where is_active order by price_paise limit 1`) },
      "/app/kids/workshops/[id]": { id: await q(`select id as v from kids_workshops where publication_state = 'published' order by start_date limit 1`) },
      "/app/kids/shop/[category]": { category: await q(`select category_id as v from store_products where is_active group by category_id order by count(*) desc limit 1`) },
      "/app/kids/shop/c/[slug]": { slug: await q(`select slug as v from store_collections where is_active order by sort limit 1`) },
      "/app/kids/shop/p/[slug]": { slug: await q(`select slug as v from store_products where is_active and stock > 0 order by is_featured desc, sku limit 1`) },
      "/app/kids/shop/orders/[id]": { id: await qid("store:1") },
    };
    const clean: Record<string, Record<string, string>> = {};
    for (const [k, v] of Object.entries(map)) {
      clean[k] = Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"));
    }
    return clean;
  } finally {
    await pool.end();
  }
}

/** localStorage for a filled cart (one vendor) and a filled RUXs Store bag. */
async function storageSeed() {
  const pool = new Pool({ connectionString: QA_DB });
  try {
    const vendor = await pool.query<{ id: string; slug: string; name: string; delivery_fee_paise: number; min_order_paise: number | null }>(
      `select id, slug, name, delivery_fee_paise, null::int as min_order_paise from vendors where slug = 'maa-annapurna-rasoi-ranchi'`
    );
    const v = vendor.rows[0];
    const items = v
      ? (
          await pool.query<{ id: string; name: string; price_paise: number; is_veg: boolean | null }>(
            `select id, name, price_paise, is_veg from products where vendor_id = $1 and archived_at is null and allow_one_time order by price_paise limit 2`,
            [v.id]
          )
        ).rows
      : [];
    const cart = v
      ? {
          vendorSlug: v.slug,
          vendorName: v.name,
          deliveryFeePaise: v.delivery_fee_paise,
          minOrderPaise: 0,
          items: items.map((p, i) => ({ productId: p.id, name: p.name, unitPricePaise: p.price_paise, qty: i + 1, isVeg: p.is_veg })),
        }
      : null;
    const bagRows = (
      await pool.query<{ id: string; slug: string; name: string; price_paise: number; stock: number; images: string[] }>(
        `select id, slug, name, price_paise, stock, images from store_products where is_active and stock > 0 order by sku limit 2`
      )
    ).rows;
    const bag = { items: bagRows.map((p, i) => ({ productId: p.id, slug: p.slug, name: p.name, image: p.images[0] ?? null, unitPricePaise: p.price_paise, maxQty: Math.min(10, p.stock), qty: Math.min(i + 1, p.stock) })) };
    return { "ruxs-cart-v1": cart, "ruxs-store-bag-v1": bag.items.length ? bag : null };
  } finally {
    await pool.end();
  }
}

async function signIn(context: BrowserContext) {
  const { refreshToken, accessToken } = await mintQaSession();
  const url = new URL(BASE);
  // Same shapes as client-app-impl.ts: structured refresh cookie + ["refresh","access"] access cookie.
  // Values are URI-encoded; both the browser SDK (cookie.parseCookie) and Next's cookies() decode them.
  const refreshValue = JSON.stringify({ refresh_token: refreshToken, updated_at_millis: Date.now() });
  const common = { domain: url.hostname, path: "/", httpOnly: false, secure: url.protocol === "https:", sameSite: "Lax" as const };
  await context.addCookies([
    { name: `hexclave-refresh-${projectId()}--default`, value: encodeURIComponent(refreshValue), ...common },
    { name: "hexclave-access", value: encodeURIComponent(JSON.stringify([refreshToken, accessToken])), ...common },
  ]);
}

type Shot = { route: string; url: string; status: number | null; finalUrl: string; files: string[]; ok: boolean; error?: string; consoleErrors: number };

const fileName = (route: string) => route.replace(/^\//, "").replace(/[[\]]/g, "").replace(/\//g, "__") || "root";

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
  // Hide the Next.js dev indicator ("Compiling…" pill) so it is not mistaken for app UI.
  // The overlay stays in the DOM, so errorOverlay() can still read it.
  await page.addStyleTag({ content: "nextjs-portal{visibility:hidden!important}" }).catch(() => {});
}

async function errorOverlay(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const portal = document.querySelector("nextjs-portal");
    const text = portal?.shadowRoot?.textContent ?? "";
    if (/Unhandled Runtime Error|Runtime Error|Build Error|Console Error/i.test(text)) return text.slice(0, 300);
    const body = document.body?.innerText ?? "";
    if (/Application error: a (server|client)-side exception/i.test(body)) return body.slice(0, 300);
    return null;
  });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const patterns = discoverRoutes();
  const params = await resolveParams();
  const storage = await storageSeed();
  const selected = patterns.filter((p) => ONLY.length === 0 || ONLY.some((o) => (o === "/app" ? p === "/app" : p.includes(o))));

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IN", timezoneId: "Asia/Kolkata" });
  await context.addInitScript((seed: Record<string, unknown>) => {
    try {
      for (const [k, v] of Object.entries(seed)) if (v && !localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v));
      localStorage.setItem("ruxs-gps-asked", "1");
      localStorage.setItem("ruxs_pwa_dismissed", String(Date.now()));
    } catch {
      // storage blocked: screens still render
    }
  }, storage);

  if (!flag("--signed-out")) {
    await signIn(context);
    const probe = await context.newPage();
    await probe.goto(BASE + "/app", { waitUntil: "load", timeout: 180_000 });
    if (new URL(probe.url()).pathname.startsWith("/sign-in")) {
      await browser.close();
      throw new Error("Session cookies were not accepted: /app redirected to /sign-in");
    }
    await probe.close();
    console.log("✓ signed in as QA user");
  }

  const shots: Shot[] = [];
  const page = await context.newPage();
  let consoleErrors = 0;
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors++;
  });
  for (const pattern of selected) {
    consoleErrors = 0;
    const p = params[pattern] ?? {};
    const missing = [...pattern.matchAll(/\[(\w+)\]/g)].map((m) => m[1]!).filter((k) => !p[k]);
    const url = pattern.replace(/\[(\w+)\]/g, (_, k: string) => encodeURIComponent(p[k] ?? ""));
    const shot: Shot = { route: pattern, url, status: null, finalUrl: "", files: [], ok: false, consoleErrors: 0 };
    shots.push(shot);
    if (missing.length) {
      shot.error = `unresolved params: ${missing.join(", ")}`;
      console.log(`✗ ${pattern} (${shot.error})`);
      continue;
    }
    try {
      const res = await page.goto(BASE + url, { waitUntil: "load", timeout: 180_000 });
      await settle(page);
      shot.status = res?.status() ?? null;
      shot.finalUrl = page.url().replace(BASE, "");
      const name = fileName(pattern);
      await page.screenshot({ path: path.join(OUT, `${name}.png`) });
      await page.screenshot({ path: path.join(OUT, `${name}.full.png`), fullPage: true });
      shot.files.push(`${name}.png`, `${name}.full.png`);
      if (DESKTOP_ROUTES.has(pattern)) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await settle(page);
        await page.screenshot({ path: path.join(OUT, `${name}.desktop.png`), fullPage: true });
        shot.files.push(`${name}.desktop.png`);
        await page.setViewportSize({ width: 390, height: 844 });
      }
      const overlay = await errorOverlay(page);
      const signedOut = shot.finalUrl.startsWith("/sign-in");
      shot.ok = (shot.status ?? 0) < 400 && !overlay && (flag("--signed-out") || !signedOut);
      if (overlay) shot.error = `error overlay: ${overlay.replace(/\s+/g, " ")}`;
      else if (signedOut && !flag("--signed-out")) shot.error = "redirected to /sign-in";
      else if ((shot.status ?? 0) >= 400) shot.error = `HTTP ${shot.status}`;
    } catch (err) {
      shot.error = err instanceof Error ? err.message.split("\n")[0] : String(err);
    }
    shot.consoleErrors = consoleErrors;
    console.log(`${shot.ok ? "✓" : "✗"} ${url}${shot.finalUrl && shot.finalUrl !== url ? ` -> ${shot.finalUrl}` : ""}${shot.error ? ` (${shot.error})` : ""}`);
  }
  await browser.close();

  const manifest = { out: OUT, base: BASE, takenAt: new Date().toISOString(), viewport: "390x844@2x", shots };
  writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
  const failed = shots.filter((s) => !s.ok);
  console.log(`\n${shots.length - failed.length}/${shots.length} routes ok. Manifest: ${path.join(OUT, "manifest.json")}`);
  for (const s of shots) for (const f of s.files) console.log(path.join(OUT, f));
  if (failed.length) process.exitCode = 1;
}

await main();
