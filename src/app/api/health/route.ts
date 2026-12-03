// Liveness probe for CI smoke tests and uptime monitors.
// It proves the Worker boots and Next.js routes requests. It never touches the
// database or secrets, so it stays cheap and safe to poll every minute.
// `NEXT_PUBLIC_BUILD_SHA` is inlined at build time by the deploy job; CI waits
// until the live commit matches before it calls a deploy healthy.
export function GET() {
  return Response.json(
    { ok: true, commit: process.env.NEXT_PUBLIC_BUILD_SHA ?? "dev" },
    { headers: { "cache-control": "no-store" } }
  );
}
