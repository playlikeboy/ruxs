import { Suspense } from "react";
import { redirect } from "next/navigation";
import { HexclaveHandler } from "@hexclave/next";

export const dynamic = "force-dynamic";

// Our own sign-in and sign-up pages replace the handler's (see urls in lib/auth/client.ts).
// The handler would redirect there on the client, but it retries that redirect while the
// signed-in /sign-in -> /app hop is in flight and trips Hexclave's redirect-loop guard
// ("Redirect loop detected ... attempted 5 times"). Redirecting on the server avoids it.
const OWN_PAGES: Record<string, string> = { "sign-in": "/sign-in", "sign-up": "/sign-up" };

export default async function Handler(props: {
  params: Promise<{ hexclave: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await props.params;
  const searchParams = await props.searchParams;

  const ownPage = params.hexclave.length === 1 ? OWN_PAGES[params.hexclave[0]!.toLowerCase()] : undefined;
  if (ownPage) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
    }
    redirect(query.size ? `${ownPage}?${query}` : ownPage);
  }

  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-muted">Authenticating…</div>}>
      <div className="mx-auto max-w-md px-4 py-8">
        <HexclaveHandler fullPage={false} params={params} searchParams={searchParams} />
      </div>
    </Suspense>
  );
}
