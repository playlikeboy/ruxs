// Play Store promo video: real screens of the household app with captions and a voiceover.
//
//   bun docs/play-store/tools/video.mjs              # 1920x1080 landscape
//   bun docs/play-store/tools/video.mjs --portrait   # 1080x1920 cut
//
// How it works: one browser page holds the caption and phone-sized iframes of the local QA
// app (signed in as the QA household, see session.mjs). The script steps time forward one
// frame at a time, scrolls the iframe, takes a screenshot, and ffmpeg joins the frames with
// the voiceover clips in .qa/play-store/vo/ (01.mp3 ... 08.mp3, made with the ElevenLabs
// voice used for the site's films; the lines are in SCENES below). No music: the repo has
// no standalone music track.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ASSETS, BASE, HIDE_DEV_UI, ROOT, SCRATCH, launch, open, signedInContext, stagePage } from "./session.mjs";

const portrait = process.argv.includes("--portrait");
const W = portrait ? 1080 : 1920;
const H = portrait ? 1920 : 1080;
const FPS = 30;
const PHONE = { width: 380, height: 720 };
const VO_DIR = path.join(SCRATCH, "vo");

/**
 * `say` is the voiceover line as written for the voice ("Rucks" is how RUXs is said).
 * A scene shows `route`, scrolled by `scroll` pixels; with `route2` it shows a second screen
 * for its second half.
 */
const SCENES = [
  { vo: "01", caption: "Meet RUXs, your\nneighbourhood’s app", say: "Meet Rucks, your neighbourhood's app.", card: true },
  { vo: "02", caption: "Classes, kits and everyday services near you", say: "Classes, kits and everyday services from providers near you.", route: "/app", scroll: 430 },
  { vo: "03", caption: "Find kids’ classes by age and topic", say: "Find kids' classes by age and topic.", route: "/app/kids", scroll: 380 },
  { vo: "04", caption: "Kids’ providers are reviewed by RUXs", say: "Kids' providers are reviewed by Rucks.", route: "/app/kids/providers/robosparks-kids-stem-ranchi", scroll: 260 },
  { vo: "05", caption: "Learning kits from the RUXs Store", say: "Learning kits from our own store.", route: "/app/kids/shop/p/solar-robot-kit", scroll: 240 },
  { vo: "06", caption: "One bag, simple checkout", say: "One bag, simple checkout.", route: "/app/cart", scroll: 160 },
  { vo: "07", caption: "Track orders, bookings and daily plans", say: "Track your orders, bookings and daily plans.", route: "/app/orders", scroll: 0, route2: "/app/plans", scroll2: 200 },
  { vo: "08", caption: "RUXs\nYour neighbourhood, in one app", say: "Rucks. Your neighbourhood, in one app.", card: true, end: true },
];

const LEAD = 0.35; // silence before each line
const TAIL = 0.55; // hold after each line

function duration(file) {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());
}

function timeline() {
  let at = 0;
  return SCENES.map((scene, i) => {
    const file = path.join(VO_DIR, `${scene.vo}.mp3`);
    if (!existsSync(file)) throw new Error(`Missing voiceover clip ${file}`);
    const length = LEAD + duration(file) + TAIL + (i === SCENES.length - 1 ? 0.6 : 0);
    const entry = { ...scene, file, start: at, length };
    at += length;
    return entry;
  });
}

function stageHtml(scenes) {
  const scale = portrait ? 1.72 : 1.28;
  const phoneW = Math.round(PHONE.width * scale);
  const phoneH = Math.round(PHONE.height * scale);
  const phoneLeft = portrait ? Math.round((W - phoneW) / 2) : 1220;
  const phoneTop = portrait ? 560 : Math.round((H - phoneH) / 2);
  const text = portrait
    ? `left:90px;right:90px;top:250px;font-size:68px`
    : `left:150px;width:900px;top:50%;transform:translateY(-50%);font-size:84px`;
  const frames = scenes
    .flatMap((s) => [s.route && { key: s.vo, route: s.route }, s.route2 && { key: `${s.vo}b`, route: s.route2 }])
    .filter(Boolean)
    .map((s) => `<iframe data-vo="${s.key}" src="${BASE + s.route}" style="position:absolute;inset:0;width:${PHONE.width}px;height:${PHONE.height}px;border:0;opacity:0;background:#FFFDF8"></iframe>`)
    .join("");
  const mark = `${BASE}/brand/ruxs-cute-mark.png`;
  return `<div id="stage" style="font-family:Geist,system-ui,sans-serif;color:#20241F;width:${W}px;height:${H}px;background:#FFF0E8;position:relative;overflow:hidden">
    <div id="lockup" style="position:absolute;left:${portrait ? 90 : 150}px;top:${portrait ? 110 : 110}px;display:flex;align-items:center;gap:22px">
      <img src="${mark}" style="width:80px;height:80px" /><span style="font-weight:800;letter-spacing:-0.03em;font-size:50px;color:#BD4B2A">RUXs</span>
    </div>
    <h1 id="caption" style="position:absolute;${text};margin:0;line-height:1.08;font-weight:600;letter-spacing:-0.025em;white-space:pre-line"></h1>
    <div id="phone" style="position:absolute;left:${phoneLeft}px;top:${phoneTop}px;width:${phoneW}px;height:${phoneH}px;border-radius:${Math.round(22 * scale)}px;overflow:hidden;box-shadow:0 24px 64px rgba(32,36,31,0.16);background:#FFFDF8">
      <div style="width:${PHONE.width}px;height:${PHONE.height}px;transform:scale(${scale});transform-origin:0 0;position:relative">${frames}</div>
    </div>
    <div id="card" style="position:absolute;inset:0;background:#FFF0E8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:36px;text-align:center;opacity:0">
      <img src="${mark}" style="width:${portrait ? 300 : 260}px;height:${portrait ? 300 : 260}px" />
      <h1 id="cardText" style="margin:0;max-width:${portrait ? 900 : 1400}px;font-size:${portrait ? 76 : 88}px;line-height:1.1;font-weight:600;letter-spacing:-0.025em;white-space:pre-line"></h1>
      <p id="cardSub" style="margin:0;font-size:${portrait ? 40 : 40}px;color:#5F5A51"></p>
    </div>
  </div>`;
}

/** Runs in the page: puts every element where it belongs at time `t` (seconds). */
function seek({ t, scenes, hideCss }) {
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => 1 - Math.pow(1 - clamp(v), 3);
  const scene = scenes.find((s) => t >= s.start && t < s.start + s.length) ?? scenes[scenes.length - 1];
  const local = t - scene.start;
  const fadeIn = ease(local / 0.35);
  const card = document.getElementById("card");
  const caption = document.getElementById("caption");
  if (scene.card) {
    card.style.opacity = String(scene.end ? fadeIn : 1 - ease((local - (scene.length - 0.3)) / 0.3));
    const [first, ...rest] = scene.caption.split("\n");
    document.getElementById("cardText").textContent = scene.end ? first : scene.caption;
    document.getElementById("cardSub").textContent = scene.end ? rest.join(" ") + " · ruxs.in" : "";
  } else {
    card.style.opacity = "0";
  }
  if (!scene.card) {
    caption.textContent = scene.caption;
    caption.style.opacity = String(fadeIn);
  }
  const second = Boolean(scene.route2) && local >= scene.length / 2;
  const key = second ? `${scene.vo}b` : scene.vo;
  const viewLocal = second ? local - scene.length / 2 : local;
  const viewLength = scene.route2 ? scene.length / 2 : scene.length;
  for (const frame of document.querySelectorAll("iframe")) {
    // A screen that reloaded itself loses its stylesheet: hide the dev-only overlays again.
    const doc = frame.contentDocument;
    if (doc && !doc.__devUiHidden) {
      const sheet = new frame.contentWindow.CSSStyleSheet();
      sheet.replaceSync(hideCss);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      doc.__devUiHidden = true;
    }
    const mine = frame.dataset.vo === key;
    frame.style.opacity = mine ? String(ease(viewLocal / 0.35)) : "0";
    frame.style.zIndex = mine ? "2" : "1";
    if (mine) {
      // Hold, scroll, hold.
      const progress = ease((viewLocal - 0.7) / Math.max(0.6, viewLength - 1.5));
      frame.contentWindow.scrollTo(0, Math.round(progress * ((second ? scene.scroll2 : scene.scroll) ?? 0)));
    }
  }
}

function srtTime(s) {
  const ms = Math.round(s * 1000);
  const pad = (n, l = 2) => String(n).padStart(l, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

async function main() {
  const scenes = timeline();
  const total = scenes.at(-1).start + scenes.at(-1).length;
  const name = portrait ? "promo-1080x1920" : "promo-1920x1080";
  const framesDir = path.join(SCRATCH, `frames-${name}`);
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  console.log(`${name}: ${total.toFixed(2)} s, ${Math.ceil(total * FPS)} frames`);

  const browser = await launch();
  const context = await signedInContext(browser, { width: W, height: H, scale: 1 });
  const page = await context.newPage();

  // Something in the bag for the checkout scene.
  await open(page, "/app/kids/shop/p/solar-robot-kit");
  const add = page.getByRole("button", { name: /add to bag/i }).first();
  if (await add.count()) await add.click();
  await page.waitForTimeout(1500);

  await page.close();
  const stage = await stagePage(context);
  await stage.setViewportSize({ width: W, height: H });
  await stage.evaluate((markup) => {
    document.body.innerHTML = markup;
    document.body.style.cssText = "margin:0;overflow:hidden";
  }, stageHtml(scenes));
  // Wait for every screen, hide dev-only overlays and scrollbars inside them.
  await stage.waitForFunction(() => [...document.querySelectorAll("iframe")].every((f) => f.contentDocument?.readyState === "complete" && f.contentWindow.location.pathname.startsWith("/app")), null, { timeout: 600_000 });
  await stage.waitForFunction(
    () => [...document.querySelectorAll("iframe")].every((f) => !/Checking (prices|delivery)/.test(f.contentDocument.body.innerText) && !f.contentWindow.location.pathname.startsWith("/sign-in")),
    null,
    { timeout: 120_000 }
  );
  await stage.waitForTimeout(3000);

  const hideCss = HIDE_DEV_UI + "html{scrollbar-width:none;scroll-behavior:auto!important}::-webkit-scrollbar{display:none}";
  const frames = Math.ceil(total * FPS);
  for (let i = 0; i < frames; i++) {
    await stage.evaluate(seek, { t: i / FPS, scenes, hideCss });
    await stage.screenshot({ path: path.join(framesDir, `${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 96 });
    if (i % 90 === 0) console.log(`frame ${i}/${frames}`);
  }
  await browser.close();

  // Voiceover: each clip starts LEAD seconds into its scene.
  const inputs = scenes.flatMap((s) => ["-i", s.file]);
  const delays = scenes.map((s, i) => `[${i + 1}:a]adelay=${Math.round((s.start + LEAD) * 1000)}:all=1[a${i}]`).join(";");
  const mix = `${delays};${scenes.map((_, i) => `[a${i}]`).join("")}amix=inputs=${scenes.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,apad[aout]`;
  const out = path.join(SCRATCH, `${name}.mp4`);
  execFileSync(
    "ffmpeg",
    ["-loglevel", "error", "-y", "-framerate", String(FPS), "-i", path.join(framesDir, "%05d.jpg"), ...inputs, "-filter_complex", mix, "-map", "0:v", "-map", "[aout]",
      "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-t", total.toFixed(3), "-movflags", "+faststart", out],
    { stdio: "inherit" }
  );
  rmSync(framesDir, { recursive: true, force: true });
  console.log("wrote", path.relative(ROOT, out));

  if (!portrait) {
    const srt = scenes.map((s, i) => `${i + 1}\n${srtTime(s.start + LEAD)} --> ${srtTime(s.start + s.length - 0.15)}\n${s.say.replace(/Rucks/g, "RUXs")}\n`).join("\n");
    mkdirSync(ASSETS, { recursive: true });
    writeFileSync(path.join(ASSETS, "promo-captions.srt"), srt);
    console.log("wrote docs/play-store/assets/promo-captions.srt");
  }
}

await main();
