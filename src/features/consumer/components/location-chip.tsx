"use client";

import { useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LocateFixed, MapPin } from "lucide-react";
import { saveLocation } from "@/features/consumer/actions";

const ASKED_KEY = "ruxs-gps-asked";

export function LocationChip({
  label,
  source,
}: {
  label: string | null;
  source: "address" | "gps" | "approx" | "none";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const autoTried = useRef(false);

  function locate(auto: boolean, attempt = 0) {
    if (!("geolocation" in navigator)) {
      if (!auto) toast.error("Location isn't available on this device");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        startTransition(async () => {
          const res = await saveLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
          if (!res.ok) {
            if (!auto) toast.error(res.error);
            return;
          }
          if (res.needsAddress && !auto) {
            const qs = new URLSearchParams({
              area: res.area,
              city: res.city,
              lat: String(pos.coords.latitude),
              lng: String(pos.coords.longitude),
            });
            router.push("/app/account?" + qs.toString());
            return;
          }
          if (!auto) toast.success("Showing stores near you");
          router.refresh();
        });
      },
      (err) => {
        // A cold GPS often reports "unavailable" or times out on the first try.
        if (err.code !== err.PERMISSION_DENIED && attempt < 2) {
          setTimeout(() => locate(auto, attempt + 1), 1500 * (attempt + 1));
          return;
        }
        if (!auto) toast.error("Allow location access to find stores near you");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }

  // First visit with no GPS fix: ask once, automatically. Later visits keep the saved point.
  useEffect(() => {
    if (autoTried.current || source === "address" || source === "gps") return;
    autoTried.current = true;
    let asked = false;
    try {
      asked = window.localStorage.getItem(ASKED_KEY) === "1";
      window.localStorage.setItem(ASKED_KEY, "1");
    } catch {
      // Storage blocked: still ask, just not remembered.
    }
    if (!asked) locate(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Link
        href="/app/account"
        className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-2 text-ui-body font-semibold text-ink transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <MapPin className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <span className="sr-only">{source === "approx" ? "Approximate location: " : "Deliver to: "}</span>
        <span className="truncate">{label ?? "Set your location"}</span>
      </Link>
      <button
        type="button"
        onClick={() => locate(false)}
        disabled={pending}
        aria-label={source === "gps" || source === "address" ? "Update my location" : "Use my exact location"}
        aria-busy={pending}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-sunken disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <LocateFixed className={"h-5 w-5 " + (pending ? "animate-spin motion-reduce:animate-none" : "")} aria-hidden="true" />
      </button>
    </div>
  );
}
