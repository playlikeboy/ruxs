# RUXs for Android

A [Capacitor 9](https://capacitorjs.com/docs) app that opens the live site, `https://ruxs.in/app`, in a full-screen WebView. RUXs is server-rendered, so nothing from the Next.js app is bundled: a web deploy updates the app's content straight away, and the app itself only changes when this folder changes.

| | |
| --- | --- |
| Application ID | `in.ruxs.app` |
| Version | `1.0.0` (versionCode `1`) |
| Android | 8.0 and newer (minSdk 26), targetSdk 37 |
| Permissions | Internet; location, asked only when the site's "use my location" needs it |

This folder has its own `package.json`. The root `tsconfig.json` and `eslint.config.mjs` ignore `mobile/`, and nothing here is part of the web bundle or the Workers build.

## What is in here

| Path | What it is |
| --- | --- |
| `capacitor.config.ts` | App id, the site URL, the hosts allowed in the WebView, status bar settings |
| `www/index.html` | The only bundled page: "Can't reach RUXs" with a retry button |
| `android/` | The Android project (committed). Native code is in `android/app/src/main/java/in/ruxs/app/` |
| `assets/` | Icon sources, built from `../public/brand/ruxs-cute-mark.png` |
| `scripts/generate-assets.mjs` | Rebuilds `assets/` and every launcher icon size (`npm run assets`) |
| `scripts/build-release.sh` | Builds the signed APK and AAB into `dist/` |

## How the shell behaves

All of this is in `RuxsShellPlugin.java`, `ShellWebViewClient.java` and `ShellChromeClient.java`.

- **Links.** Pages on `ruxs.in` stay in the app. `upi:`, `intent:`, `tel:`, `mailto:`, `whatsapp:` and similar links open the app that owns them. Any other website opens in the browser.
- **Google sign-in.** Google does not allow sign-in inside a WebView. When the sign-in page sends the user to `accounts.google.com`, the app opens that step in a Custom Tab. Google returns to `https://ruxs.in/handler/oauth-callback`, which is an App Link, so Android hands it back to the app and the WebView finishes the sign-in. This needs `assetlinks.json` to be live (see below). Email code and email + password sign-in run inside the WebView and need nothing extra.
- **Payments.** Razorpay Checkout runs in its iframe. Bank, card and wallet pages that Razorpay opens with `window.open()` appear in a full-screen sheet with a Close button. UPI app links open the UPI app.
- **Back.** Goes back one page. On the first page it leaves the app.
- **No connection.** Shows `www/index.html` and returns to the page as soon as the site answers. The site's PWA service worker (`public/sw.js`) is not used in the app: offline, it would answer every page with a cached copy of the home page.
- **App Links.** `https://ruxs.in/app` and anything under `/app/` open in the app.
- **User agent.** The WebView adds `RUXsAndroid/<version>`. The site uses it to hide "install the app" prompts (`src/components/pwa/install-app-prompt.tsx`).

Not in this version: push notifications. Android WebView has no Web Push, so the site's notification toggle shows as unsupported inside the app. Adding push means Firebase Cloud Messaging and `@capacitor/push-notifications`.

## Set up a build machine

You need Node 24 or newer, JDK 21 and the Android SDK. Android Studio is optional.

```bash
# JDK 21 (any vendor). Example without root:
mkdir -p ~/jdks && cd ~/jdks
curl -fsSL -o jdk21.tgz "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse"
tar xzf jdk21.tgz && rm jdk21.tgz

# Android SDK command-line tools: download "Command line tools only" from
# https://developer.android.com/studio and unzip to ~/android-sdk/cmdline-tools/latest
export JAVA_HOME=$(ls -d ~/jdks/jdk-21*) ANDROID_HOME=~/android-sdk
yes | $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --sdk_root=$ANDROID_HOME \
  "platforms/android-37.0" "build-tools/37.0.0" "platform-tools"

cd mobile && npm install
```

`scripts/build-release.sh` looks for the JDK in `~/jdks/jdk-21*` and the SDK in `~/android-sdk`. Set `JAVA_HOME` and `ANDROID_HOME` to use other locations.

## Signing

Release builds are signed with the **upload key**. It is not in the repo and must never be.

```
~/ruxs-android-keys/
  ruxs-upload.keystore       PKCS12, alias ruxs-upload, RSA 4096, valid until 2056
  keystore-password.txt      the store and key password
  keystore.properties        what Gradle reads: storeFile, storePassword, keyAlias, keyPassword
```

Gradle reads `~/ruxs-android-keys/keystore.properties`, or the file named by `RUXS_KEYSTORE_PROPERTIES`. Without it, the release build is unsigned and `build-release.sh` stops.

**Back the whole folder up somewhere safe** (a password manager and an offline copy). The APK on ruxs.in is signed with this key: if it is lost, people who installed that APK cannot update and must uninstall first. On Google Play it is the upload key, which Google can reset on request, but that takes days.

Certificate SHA-256 of the upload key:

```
E8:D3:57:93:BE:16:B9:20:4F:CC:F8:2E:66:8F:B0:47:26:33:3B:D5:1E:E4:38:A0:86:25:46:B6:AA:1E:7A:E6
```

To print it again: `keytool -list -v -keystore ~/ruxs-android-keys/ruxs-upload.keystore -storepass:file ~/ruxs-android-keys/keystore-password.txt`

## Build

```bash
cd mobile
npm run build          # signed APK and AAB
npm run build:apk      # APK only
npm run build:aab      # AAB only
```

Output:

- `dist/ruxs-<version>.apk`: for direct download. Copy it to `../public/downloads/ruxs-android.apk`.
- `dist/ruxs-<version>.aab`: for Google Play.

Check a build before shipping it:

```bash
BT=$ANDROID_HOME/build-tools/37.0.0
$BT/aapt2 dump badging dist/ruxs-1.0.0.apk | grep -E "^package|SdkVersion|uses-permission"
$BT/apksigner verify --verbose --print-certs dist/ruxs-1.0.0.apk
```

## App Links and passkeys: `assetlinks.json`

`../public/.well-known/assetlinks.json` tells Android that `in.ruxs.app` may open `https://ruxs.in` links (and use passkeys saved for ruxs.in). It lists the SHA-256 of every certificate the app can be signed with:

1. The upload key above. This covers the APK downloaded from ruxs.in.
2. **The Play app signing key.** Google re-signs Play installs with its own key. After the first upload, copy the SHA-256 from Play Console → Test and release → App integrity → App signing, add it to `sha256_cert_fingerprints`, and deploy the site. Until then Google sign-in will not return to the app for people who installed from Play.

After a deploy, check it:

```bash
curl -sI https://ruxs.in/.well-known/assetlinks.json   # 200, content-type: application/json
curl -s "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://ruxs.in&relation=delegate_permission/common.handle_all_urls"
adb shell pm get-app-links in.ruxs.app                 # ruxs.in: verified
```

## Release a new version

1. In `android/app/build.gradle` raise `versionCode` by one (Play rejects a number it has seen) and set `versionName`.
2. Set the same version in `appendUserAgent` in `capacitor.config.ts` and in `package.json`.
3. `npm run build`.
4. Direct download: copy the APK to `../public/downloads/ruxs-android.apk`, update `androidApp` (version and size) in `../src/app/(marketing)/about/page.tsx`, and deploy the site.
5. Google Play: upload the AAB to a new release and add release notes (`../docs/play-store/listing.md`).

Most changes need no app release at all: anything on ruxs.in is live in the app once the site is deployed. Release the app only when this folder changes, or when Google Play raises its target API level.

## Change the icon

Replace `../public/brand/ruxs-cute-mark.png` (1024×1024), run `npm run assets`, and rebuild. The launch screen uses the same icon on cream (`android/app/src/main/res/values/styles.xml`).

## Test on a device or emulator

```bash
adb install -r dist/ruxs-1.0.0.apk
adb shell am start -a android.intent.action.VIEW -d "https://ruxs.in/app/kids" in.ruxs.app   # App Link
```

`./gradlew assembleDebug` (in `android/`) builds a debug APK whose WebView can be inspected at `chrome://inspect`.
