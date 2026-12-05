// Shared by capture.mjs and video.mjs: a signed-in Playwright context for the local QA app.
//
// Needs the shared QA server (scripts/qa/README.md) and the QA session in .qa/session.json
// (bun scripts/qa/hexclave.ts mints one). Nothing here talks to production.
import { chromium } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const BASE = (process.env.QA_BASE ?? "http://localhost:3150").replace(/\/$/, "");
export const ASSETS = path.join(ROOT, "docs/play-store/assets");
export const SCRATCH = path.join(ROOT, ".qa/play-store");

/** Dev-only overlays that must never appear in store art. */
export const HIDE_DEV_UI = "nextjs-portal,#__hexclave-dev-tool-root,.hexclave-config-error-overlay{display:none!important}";

function projectId() {
  const fromEnv = process.env.NEXT_PUBLIC_HEXCLAVE_PROJECT_ID;
  if (fromEnv) return fromEnv;
  const wrangler = readFileSync(path.join(ROOT, "wrangler.jsonc"), "utf8");
  const match = /"NEXT_PUBLIC_HEXCLAVE_PROJECT_ID":\s*"([^"]+)"/.exec(wrangler);
  if (!match) throw new Error("Hexclave project id not found");
  return match[1];
}

export async function launch() {
  // PW_EXE lets a machine with a different Playwright browser build point at its own Chromium.
  return chromium.launch(process.env.PW_EXE ? { executablePath: process.env.PW_EXE } : {});
}

/** A phone-sized, signed-in context. Same cookie shapes as scripts/qa/screens.ts. */
export async function signedInContext(browser, { width, height, scale }) {
  const sessionFile = path.join(ROOT, ".qa/session.json");
  if (!existsSync(sessionFile)) throw new Error("No .qa/session.json. Run: bun scripts/qa/hexclave.ts");
  const session = JSON.parse(readFileSync(sessionFile, "utf8"));
  const url = new URL(BASE);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    isMobile: true,
    hasTouch: true,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
  });
  const common = { domain: url.hostname, path: "/", httpOnly: false, secure: url.protocol === "https:", sameSite: "Lax" };
  await context.addCookies([
    {
      name: `hexclave-refresh-${projectId()}--default`,
      value: encodeURIComponent(JSON.stringify({ refresh_token: session.refreshToken, updated_at_millis: Date.now() })),
      ...common,
    },
    { name: "hexclave-access", value: encodeURIComponent(JSON.stringify([session.refreshToken, session.accessToken])), ...common },
  ]);
  await context.addInitScript(() => {
    try {
      localStorage.setItem("ruxs-gps-asked", "1");
      localStorage.setItem("ruxs_pwa_dismissed", String(Date.now()));
    } catch {
      // storage blocked: screens still render
    }
  });
  return context;
}

/**
 * Hides dev-only overlays (the Next.js indicator, the Hexclave dev tool) in a document.
 * Runs in the browser. It uses an adopted stylesheet because React removes a <style> tag
 * that it did not render from <head>.
 */
export function hideDevUiIn(doc, css) {
  const sheet = new doc.defaultView.CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
}

export async function hideDevUi(page) {
  await page.evaluate(`(${hideDevUiIn.toString()})(document, ${JSON.stringify(HIDE_DEV_UI)})`).catch(() => {});
}

export async function open(page, route) {
  // The dev server compiles a route on first visit, which can take minutes, and it may be
  // restarting: try a few times before giving up.
  let res;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await page.goto(BASE + route, { waitUntil: "load", timeout: 240_000 });
      break;
    } catch (error) {
      if (attempt === 5) throw error;
      await page.waitForTimeout(20_000);
    }
  }
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(700);
  await hideDevUi(page);
  if (new URL(page.url()).pathname.startsWith("/sign-in")) throw new Error(`${route} redirected to /sign-in: the QA session has expired`);
  if ((res?.status() ?? 0) >= 400) throw new Error(`${route} answered HTTP ${res?.status()}`);
}

/**
 * Opens an empty page on the app's own origin for composing artwork. It is not a page of the
 * app, so React and hot reload cannot replace what is drawn on it, but it can still frame app
 * screens (same origin) and it loads the brand typeface (Geist) from the app's stylesheet.
 */
export async function stagePage(context) {
  const probe = await context.newPage();
  await open(probe, "/pricing");
  const fontCss = await probe.evaluate(() => {
    const out = [];
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of rules) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const family = rule.style.getPropertyValue("font-family");
        if (!/geist/i.test(family) || /mono|fallback/i.test(family)) continue;
        const src = rule.style.getPropertyValue("src").replace(/url\((["']?)([^"')]+)\1\)/g, (_, q, u) => `url("${new URL(u, sheet.href || location.href).href}")`);
        const weight = rule.style.getPropertyValue("font-weight") || "100 900";
        const range = rule.style.getPropertyValue("unicode-range");
        out.push(`@font-face{font-family:"Geist";font-style:normal;font-weight:${weight};src:${src};${range ? `unicode-range:${range};` : ""}}`);
      }
    }
    return out.join("\n");
  });
  await probe.close();
  if (!fontCss) throw new Error("Could not find the Geist @font-face rules on /pricing");
  const url = BASE + "/__play-store-stage";
  await context.route(url, (route) =>
    route.fulfill({ contentType: "text/html", body: `<!doctype html><html><head><meta charset="utf-8"><style>${fontCss}</style></head><body></body></html>` })
  );
  const page = await context.newPage();
  await page.goto(url);
  return page;
}
