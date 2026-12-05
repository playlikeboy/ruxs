# Google Play launch checklist for RUXs

Steps for the owner, in order. Policy facts were checked against Google's help pages on 5 December 2026; Play Console is the final word if it shows something different.

Files you will need:

| What | Where |
| --- | --- |
| App bundle for Play | `mobile/dist/ruxs-1.0.0.aab` (rebuild with `cd mobile && npm run build`) |
| Upload key | `~/ruxs-android-keys/` on the build machine. **Back it up first** (see `mobile/README.md`) |
| Listing text, English and Hindi | `docs/play-store/listing.md` |
| Icon, feature graphic, screenshots | `docs/play-store/assets/` |
| Promo video | `.qa/play-store/promo-1920x1080.mp4` (landscape, upload this one to YouTube) and `.qa/play-store/promo-1080x1920.mp4` (vertical cut for Shorts, Reels or WhatsApp status). `.qa/` is not committed: copy the files somewhere safe, or rebuild them with `bun docs/play-store/tools/video.mjs` |
| Data safety, rating and audience answers | `docs/play-store/data-safety.md` |

## Before you start

- [ ] **Account deletion page and in-app link.** Play will not approve an app with sign-up and no deletion path. Details are in `data-safety.md` section 1. This is the one item that needs new work on the site.
- [ ] **Deploy the site** with this branch, so these are live:
  - `https://ruxs.in/.well-known/assetlinks.json` (lets the app open ruxs.in links and finish Google sign-in)
  - `https://ruxs.in/downloads/ruxs-android.apk` and the "Get the app" section on `/about`
  - the change that hides "Install the RUXs app" prompts inside the app
- [ ] Check after the deploy: `curl -sI https://ruxs.in/.well-known/assetlinks.json` answers `200` with `content-type: application/json`.
- [ ] **Try the APK on a real phone**: install it from `/about`, sign in with an email code, sign in with Google, place a test order with an online payment, and open a `https://ruxs.in/app/...` link from WhatsApp. The app was tested on an Android 16 emulator only, signed out (see the hand-off report for exactly what was and was not tested).
- [ ] Back up `~/ruxs-android-keys/` to a password manager and one offline copy.
- [ ] Look through the screenshots for any QA seed name you do not want public (`listing.md`, "Graphics").
- [ ] Decide whether to give Google sign-in its own Google OAuth client in Hexclave. Today Google's screen says "to continue to stack-auth.com", because the project uses Hexclave's shared Google keys. It works, but it does not say RUXs.

## 1. Create the developer account

- [ ] Go to <https://play.google.com/console/signup> with the Google account that should own the app.
- [ ] Choose the account type.
  - **Personal:** quicker to open. A personal account created after 13 November 2023 must run a closed test with **at least 12 testers opted in for 14 days in a row** before it can apply for production (step 5).
  - **Organization:** needs a D-U-N-S number, and the account details must match the Dun & Bradstreet profile. The closed-test rule does not apply. Choose this if RUXs is a registered company and you have, or can wait for, a D-U-N-S number.
- [ ] Pay the one-time **US$25** registration fee.
- [ ] Complete identity verification: legal name and address, a contact email and a phone number, each verified. Google may ask for an identity document, and for a personal account it asks you to verify that you have a real Android device using the Play Console app. Verified developer details are shown on Google Play.
- [ ] Wait for verification. It can take a few days. You cannot publish before it finishes.

## 2. Create the app

- [ ] Play Console → **Create app**.
  - App name: from `listing.md`
  - Default language: English (India)
  - App or game: App
  - Free or paid: Free
  - Accept the declarations.

## 3. Fill in "App content" (Policy → App content)

Use `data-safety.md`. Every item must show as complete.

- [ ] Privacy policy: `https://ruxs.in/privacy`
- [ ] App access: restricted; give the reviewer an email and password account (section 5)
- [ ] Ads: No
- [ ] Content rating: answer the questionnaire (section 7)
- [ ] Target audience: 18 and over; does not appeal to children (section 6)
- [ ] Data safety: sections 1 and 2, including the account deletion URL
- [ ] Government apps, financial features, health: none (section 8)

## 4. Store listing (Grow users → Store presence → Main store listing)

- [ ] Paste the English name, short description and full description from `listing.md`.
- [ ] Upload `assets/icon-512.png`, `assets/feature-graphic-1024x500.png` and the phone screenshots in `assets/phone/` in order.
- [ ] Upload the promo video to YouTube as described in `listing.md`, then paste its URL.
- [ ] Add a translation: Hindi (hi-IN), and paste the Hindi text.
- [ ] Store settings: category, tags and contact details from `listing.md`.

## 5. Upload the app and test

- [ ] Test and release → Testing → **Internal testing** → Create new release.
- [ ] **Play App Signing:** accept it when asked ("Use Google-generated key" is the default and is fine). Google then holds the app signing key, and your keystore is the upload key.
- [ ] Upload `mobile/dist/ruxs-1.0.0.aab`. Paste the release notes from `listing.md`. Save, review, roll out to internal testing.
- [ ] **Add the Play signing certificate to the site.** Test and release → App integrity → App signing → copy the "SHA-256 certificate fingerprint" of the **app signing key**. Add it as a second entry in `sha256_cert_fingerprints` in `public/.well-known/assetlinks.json`, deploy the site, and confirm in App integrity → App links that `ruxs.in` shows as verified. Until this is done, Google sign-in does not return to the app for Play installs.
- [ ] Install from the internal testing link on a real phone and repeat the checks from "Before you start".
- [ ] **Personal account created after 13 November 2023 only:** Testing → **Closed testing** → create a track, add at least 12 testers by email or Google Group, and send them the opt-in link. All 12 must stay opted in for 14 days running; a tester who leaves and rejoins starts again. Then use "Apply for production" on the Dashboard and answer the questions about your test.
- [ ] Organization accounts and older personal accounts can skip the closed test, though a short one is still worth doing.

## 6. Go to production

- [ ] Production → Countries/regions → add India.
- [ ] Production → Create new release → add the tested bundle from the library → release notes → Review release.
- [ ] Start with a staged roll-out (for example 20%), then raise it.
- [ ] Send for review. A first review usually takes a few days and can take longer for a new account.

## 7. After approval

- [ ] On `/about`, replace "Coming soon on Google Play." with a link to `https://play.google.com/store/apps/details?id=in.ruxs.app`. Use Google's official badge artwork only, and only once the listing is live.
- [ ] Decide whether to keep the direct APK. A phone cannot have both: the APK is signed with the upload key and the Play version with Google's key, so someone with the APK must uninstall it before installing from Play. The simplest path is to remove the APK download once Play is live.
- [ ] For every update: follow "Release a new version" in `mobile/README.md`. Most changes to RUXs need no app update, because the app shows the live site.
- [ ] Each year Play raises the required target API level (it is API 36 for new apps and updates as of 31 August 2026; this build targets API 37). Rebuild with the current Capacitor before the deadline Play Console announces.

## Things review may ask about

- **"Your app is just a website."** Play allows a WebView of a site you own. The app adds App Links, a native offline screen, payment hand-off to UPI apps and Google sign-in through a Custom Tab. If asked, say that RUXs owns ruxs.in; the Digital Asset Links file proves it.
- **Children.** Use the audience statement in `data-safety.md` section 6.
- **Location.** It is optional and foreground only, used to list nearby providers.
- **Payments.** Physical goods and services through Razorpay, so Play Billing does not apply.
- **Account deletion.** Point to the page from `data-safety.md` section 1.
