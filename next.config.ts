import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const isDev = process.env.NODE_ENV === "development";
const hexclaveApi = process.env.NEXT_PUBLIC_HEXCLAVE_API_URL ?? "https://api.hexclave.com";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Older browsers ignore CSP frame-ancestors; this keeps clickjacking out for them too.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Dev bundles evaluate source maps with eval(); production never needs it.
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://static.cloudflareinsights.com https://checkout.razorpay.com`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      `connect-src 'self' ${hexclaveApi} https://*.hexclave.com https://cloudflareinsights.com https://static.cloudflareinsights.com https://api.razorpay.com https://lumberjack.razorpay.com`,
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self' https://*.hexclave.com https://api.razorpay.com",
      "worker-src 'self' blob:",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Image uploads go through a Server Action: 5 MB cap (core/media) plus multipart overhead.
  experimental: { serverActions: { bodySizeLimit: "6mb" }, agentUpgrade: "security" },
  typedRoutes: false,
  webpack(config) {
    // @hexclave/next's barrel pulls in its account-settings payments panel, which imports
    // "@stripe/stripe-js". That entry injects js.stripe.com/basil/stripe.js as a side effect
    // the moment it is evaluated, on every page with the auth SDK; our CSP blocks it, so each
    // page logged a CSP console error plus "Failed to load Stripe.js". The /pure entry has
    // the same API but only loads Stripe when loadStripe() is called, which we never do.
    config.resolve.alias = { ...config.resolve.alias, "@stripe/stripe-js$": "@stripe/stripe-js/pure" };
    return config;
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/c/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.ruxs.in" }],
        destination: "https://ruxs.in/:path*",
        permanent: true,
      },
      {
        source: "/app",
        has: [{ type: "query", key: "token", value: "(?<token>[a-f0-9]{16,128})" }],
        destination: "/c/:token",
        permanent: false,
      },
      {
        source: "/merchant",
        destination: "/merchant-panel",
        permanent: true,
      },
      {
        source: "/merchant/:path*",
        destination: "/merchant-panel/:path*",
        permanent: true,
      },
      {
        source: "/in/:path*",
        destination: "/app",
        permanent: false,
      },
    ];
  },
};

const createNextConfig = (phase: string): NextConfig => {
  if (phase === "phase-development-server") {
    initOpenNextCloudflareForDev().catch((err: unknown) => {
      console.warn("[next.config] Cloudflare dev bindings unavailable:", err instanceof Error ? err.message : err);
    });
  }
  return nextConfig;
};

export default createNextConfig;
