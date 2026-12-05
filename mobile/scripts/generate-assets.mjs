// Builds the launcher icon and adaptive icon sources from the RUXs brand mark
// (../public/brand/ruxs-cute-mark.png), then runs @capacitor/assets to write every Android
// density into android/app/src/main/res.
//
//   npm run assets
//
// Sources land in mobile/assets/ (committed, so a build does not need the web repo's images).
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mark = path.join(root, "../public/brand/ruxs-cute-mark.png");
const out = path.join(root, "assets");
// The cream painted into the mark itself, so the artwork has no visible edge.
const CREAM = "#FDFBF2";

mkdirSync(out, { recursive: true });

const canvas = (size) => sharp({ create: { width: size, height: size, channels: 4, background: CREAM } });
const markAt = (size) => sharp(mark).resize(size, size).png().toBuffer();

// Legacy square/round icons: the mark, full bleed.
await canvas(1024).composite([{ input: await markAt(1024) }]).png().toFile(path.join(out, "icon-only.png"));

// Adaptive icon: @capacitor/assets already insets the foreground to the launcher safe zone,
// so the foreground is the same full-bleed artwork on a flat cream background layer.
await canvas(1024).composite([{ input: await markAt(1024) }]).png().toFile(path.join(out, "icon-foreground.png"));
await canvas(1024).png().toFile(path.join(out, "icon-background.png"));

// No splash bitmaps: the launch screen is the adaptive icon on CREAM (res/values/styles.xml).

execFileSync(
  "npx",
  ["capacitor-assets", "generate", "--android", "--assetPath", "assets", "--iconBackgroundColor", CREAM, "--iconBackgroundColorDark", CREAM],
  { cwd: root, stdio: "inherit" }
);

// @capacitor/assets also insets the background layer, which leaves the launcher mask's edge
// unpainted. Use a flat colour for the background instead.
const res = path.join(root, "android/app/src/main/res");
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </foreground>
</adaptive-icon>
`;
for (const name of ["ic_launcher.xml", "ic_launcher_round.xml"]) writeFileSync(path.join(res, "mipmap-anydpi-v26", name), adaptive);
writeFileSync(
  path.join(res, "values/ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${CREAM}</color>\n</resources>\n`
);
for (const dir of readdirSync(res)) {
  if (dir.startsWith("mipmap-")) rmSync(path.join(res, dir, "ic_launcher_background.png"), { force: true });
}
