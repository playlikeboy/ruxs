import type { CapacitorConfig } from "@capacitor/cli";

/**
 * RUXs is server-rendered (Next.js on Cloudflare Workers), so the Android app is a
 * native shell around the live site. `www/` only holds the bundled "can't reach RUXs"
 * screen; everything else loads from https://ruxs.in.
 *
 * Capacitor documents `server.url` as a live-reload option. Here it is the product
 * design, so navigation is locked down: only ruxs.in pages load in the WebView and
 * RuxsShellPlugin (android/app/src/main/java/in/ruxs/app) sends everything else out.
 */
const config: CapacitorConfig = {
  appId: "in.ruxs.app",
  appName: "RUXs",
  webDir: "www",
  backgroundColor: "#FFFDF8",
  server: {
    url: "https://ruxs.in/app",
    androidScheme: "https",
    cleartext: false,
    allowNavigation: [
      // The site itself (www redirects to the apex). Nothing else gets the Capacitor bridge.
      // Razorpay Checkout needs no entry: it runs in an iframe and in pop-ups, and Android
      // only asks the app about top-level page loads (checked on WebView 133).
      "ruxs.in",
      "www.ruxs.in",
    ],
  },
  android: {
    backgroundColor: "#FFFDF8",
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
    // RuxsShellPlugin installs its own service worker client (it keeps the site's PWA
    // service worker out of the app).
    resolveServiceWorkerRequests: false,
    // Lets the site tell the app from a browser tab (for example to hide "install the app" prompts).
    appendUserAgent: "RUXsAndroid/1.0.0",
  },
  plugins: {
    SystemBars: {
      // The site sets viewport-fit=cover and pads with env(safe-area-inset-*).
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
      // The site is light-only: dark status and navigation bar icons.
      style: "LIGHT",
    },
  },
};

export default config;
