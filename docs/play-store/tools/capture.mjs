// Play Store screenshots, feature graphic and hi-res icon.
//
//   bun docs/play-store/tools/capture.mjs            # everything
//   bun docs/play-store/tools/capture.mjs --only bag # one screenshot (matches the file name)
//   bun docs/play-store/tools/capture.mjs --only feature   # the feature graphic alone
//   bun docs/play-store/tools/capture.mjs --reuse    # keep raw captures that already exist
//
// Real screens of the household app, taken signed in as the QA household on the local QA
// server (see session.mjs), then framed with a caption. Raw captures go to
// .qa/play-store/raw/ (gitignored); finished art goes to docs/play-store/assets/.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ASSETS, ROOT, SCRATCH, hideDevUi, launch, open, signedInContext, stagePage } from "./session.mjs";

const reuse = process.argv.includes("--reuse");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;

// 380x720 at 2x gives a 760x1440 capture that sits inside a 1080x1920 (9:16) frame.
const SCREEN = { width: 380, height: 720, scale: 2 };

// Soft accent surfaces from DESIGN.md.
const PEACH = "#FFF0E8";
const LEAF = "#E9F4E7";
const BUTTER = "#FFF4D8";
const WATER = "#E8F4FB";

/**
 * `prepare` runs before the capture (for example to put something in the bag).
 * Captions describe what the screen shows and nothing more.
 */
export const SHOTS = [
  { file: "01-home", route: "/app", tint: PEACH, caption: "Your neighbourhood,\nin one app" },
  { file: "02-kids-classes", route: "/app/kids", tint: LEAF, caption: "Find kids’ classes\nby age and topic" },
  { file: "03-provider", route: "/app/kids/providers/robosparks-kids-stem-ranchi", tint: WATER, caption: "Teachers reviewed\nby RUXs" },
  { file: "04-store-product", route: "/app/kids/shop/p/solar-robot-kit", tint: BUTTER, caption: "Learning kits from\nthe RUXs Store" },
  {
    file: "05-bag",
    route: "/app/cart",
    tint: PEACH,
    caption: "One bag,\nsimple checkout",
    prepare: async (page) => {
      await open(page, "/app/kids/shop/p/solar-robot-kit");
      const add = page.getByRole("button", { name: /add to bag/i }).first();
      if (await add.count()) await add.click();
      await page.waitForTimeout(1500);
    },
  },
  { file: "06-orders", route: "/app/orders", tint: WATER, caption: "Track every order" },
  { file: "07-bookings", route: "/app/kids/bookings", tint: LEAF, caption: "Class bookings\nin one place" },
  { file: "08-plans", route: "/app/plans", tint: BUTTER, caption: "Skip a day on\nyour daily plans" },
];

const dataUrl = (file, type = "image/png") => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const MARK = () => dataUrl(path.join(ROOT, "public/brand/ruxs-cute-mark.png"));

/** Brand lockup used on every piece of art: the mark and the wordmark, as in the site footer. */
const lockup = (size) =>
  `<div style="display:flex;align-items:center;gap:${Math.round(size * 0.28)}px">
     <img src="${MARK()}" style="width:${size}px;height:${size}px" />
     <span style="font-weight:800;letter-spacing:-0.03em;font-size:${Math.round(size * 0.62)}px;color:#BD4B2A">RUXs</span>
   </div>`;

/** Renders HTML on the stage page (see stagePage) and saves it as a PNG. */
async function render(page, { width, height, html, out }) {
  await page.setViewportSize({ width, height });
  await page.evaluate((markup) => {
    document.body.innerHTML = markup;
    document.body.style.cssText = "margin:0;padding:0;overflow:hidden;background:#FFFDF8";
    document.documentElement.style.cssText = "margin:0;padding:0;overflow:hidden";
  }, html);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => (img.onload = img.onerror = r)))));
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width, height }, omitBackground: false });
}

const FONT = "font-family:Geist,system-ui,sans-serif;color:#20241F";

function frameHtml({ caption, tint, raw }) {
  return `<div style="${FONT};width:1080px;height:1920px;background:${tint};position:relative;overflow:hidden">
    <div style="position:absolute;left:100px;top:84px">${lockup(72)}</div>
    <h1 style="position:absolute;left:100px;right:100px;top:192px;margin:0;font-size:76px;line-height:1.08;font-weight:600;letter-spacing:-0.025em;white-space:pre-line">${esc(caption)}</h1>
    <img src="${dataUrl(raw)}" style="position:absolute;left:160px;top:420px;width:760px;height:1440px;border-radius:44px;box-shadow:0 20px 56px rgba(32,36,31,0.14);background:#FFFDF8" />
  </div>`;
}

function featureHtml(rawA, rawB) {
  const card = (raw, left, top) =>
    `<img src="${dataUrl(raw)}" style="position:absolute;left:${left}px;top:${top}px;width:232px;height:440px;border-radius:20px;box-shadow:0 12px 32px rgba(32,36,31,0.14);object-fit:cover;object-position:top" />`;
  return `<div style="${FONT};width:1024px;height:500px;background:#FFF0E8;position:relative;overflow:hidden">
    <div style="position:absolute;left:64px;top:0;bottom:0;width:440px;display:flex;flex-direction:column;justify-content:center;gap:26px">
      ${lockup(72)}
      <h1 style="margin:0;font-size:48px;line-height:1.08;font-weight:600;letter-spacing:-0.025em">Your neighbourhood,<br/>in one app</h1>
      <p style="margin:0;font-size:21px;line-height:1.45;color:#5F5A51">Kids\u2019 classes, learning kits and everyday services near you</p>
    </div>
    ${card(rawA, 540, 70)}${card(rawB, 760, 120)}
  </div>`;
}

async function main() {
  const rawDir = path.join(SCRATCH, "raw");
  const phoneDir = path.join(ASSETS, "phone");
  mkdirSync(rawDir, { recursive: true });
  mkdirSync(phoneDir, { recursive: true });

  const browser = await launch();
  const app = await signedInContext(browser, SCREEN);
  const page = await app.newPage();
  const shots = SHOTS.filter((s) => !only || s.file.includes(only));
  for (const shot of shots) {
    if (reuse && existsSync(path.join(rawDir, `${shot.file}.png`))) continue;
    if (shot.prepare) await shot.prepare(page);
    await open(page, shot.route);
    // The bag prices itself on load; wait for the total before taking the picture.
    await page.waitForFunction(() => !/Checking (prices|delivery)/.test(document.body.innerText), null, { timeout: 45_000 }).catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await hideDevUi(page);
    await page.screenshot({ path: path.join(rawDir, `${shot.file}.png`) });
    console.log("captured", shot.route);
  }
  await app.close();

  // Compose on a plain browser context (1 CSS px = 1 image px).
  const art = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const canvas = await stagePage(art);
  for (const shot of shots) {
    const out = path.join(phoneDir, `${shot.file}.png`);
    await render(canvas, { width: 1080, height: 1920, html: frameHtml({ ...shot, raw: path.join(rawDir, `${shot.file}.png`) }), out });
    console.log("wrote", path.relative(ROOT, out));
  }
  if (!only || only === "feature") {
    const out = path.join(ASSETS, "feature-graphic-1024x500.png");
    await render(canvas, { width: 1024, height: 500, html: featureHtml(path.join(rawDir, "01-home.png"), path.join(rawDir, "02-kids-classes.png")), out });
    console.log("wrote", path.relative(ROOT, out));
  }
  await browser.close();

  if (!only) {
    // Hi-res icon: the same full-bleed artwork the launcher icon is built from.
    const icon = path.join(ASSETS, "icon-512.png");
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(ROOT, "mobile/assets/icon-only.png"), "-vf", "scale=512:512:flags=lanczos", "-pix_fmt", "rgba", icon]);
    console.log("wrote", path.relative(ROOT, icon));
  }
}

await main();
