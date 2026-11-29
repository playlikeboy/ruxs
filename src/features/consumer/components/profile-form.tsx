"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, Crosshair, ExternalLink, MapPin } from "lucide-react";
import { saveProfile } from "@/features/consumer/actions";
import { parseMapsCoordinates } from "@/core/maps";
import { AppButton } from "@/components/app-ui/button";
import { AppField, inputClass } from "@/components/app-ui/field";

export interface ProfileDefaults {
  name: string;
  phone: string;
  society: string;
  tower: string;
  floor: string;
  flat: string;
  landmark: string;
  area: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
}

type TextKey = Exclude<keyof ProfileDefaults, "latitude" | "longitude">;

export function ProfileForm({ defaults, next }: { defaults: ProfileDefaults; next?: string }) {
  const router = useRouter();
  const [form, setForm] = useState(defaults);
  const [pending, startTransition] = useTransition();
  const [showOptionalFields, setShowOptionalFields] = useState(
    Boolean(defaults.tower || defaults.floor || defaults.landmark)
  );
  const [mapsInput, setMapsInput] = useState("");
  const [locating, setLocating] = useState(false);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    setLocating(true);
    navigator.vibrate?.([15]);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const lng = Math.round(pos.coords.longitude * 1e6) / 1e6;
        setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        toast.success(`Location pinned: ${lat}, ${lng}`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.message || "Could not detect location. Please allow GPS access or paste a Google Maps link.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleMapsLinkChange = (val: string) => {
    setMapsInput(val);
    if (!val.trim()) return;
    const parsed = parseMapsCoordinates(val);
    if (parsed) {
      setForm((prev) => ({ ...prev, latitude: parsed.latitude, longitude: parsed.longitude }));
      toast.success(`Google Maps location updated (${parsed.latitude}, ${parsed.longitude})`);
    }
  };

  const field = (key: TextKey) => ({
    id: `profile-${key}`,
    value: form[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
    className: inputClass(),
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        // Fallback for society/building if user typed house address
        const payload = {
          ...form,
          society: form.society || form.area || "Neighbourhood",
          flat: form.flat || "House",
          area: form.area || form.society || "Local Area",
          city: form.city || "Ranchi",
        };
        startTransition(async () => {
          const res = await saveProfile(payload);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success("Address & location saved");
          if (next && next.startsWith("/app")) router.push(next);
          else router.refresh();
        });
      }}
    >
      <fieldset className="space-y-4">
        <legend className="sr-only">You</legend>
        <AppField label="Full name" htmlFor="profile-name">
          <input autoComplete="name" required placeholder="e.g. Priya Sharma" {...field("name")} />
        </AppField>
        <AppField label="Mobile number" htmlFor="profile-phone" hint="10 digits. Stores call only about your order.">
          <input autoComplete="tel" inputMode="tel" required placeholder="98xxxxxx10" aria-describedby="profile-phone-hint" {...field("phone")} />
        </AppField>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="sr-only">Address</legend>
        <AppField label="House, flat or street" htmlFor="profile-flat">
          <input required autoComplete="address-line1" placeholder="e.g. Flat 302, Green Valley Apartments" {...field("flat")} />
        </AppField>
        <AppField label="Society or landmark" htmlFor="profile-society">
          <input required autoComplete="address-line2" placeholder="e.g. Near Lalpur Chowk" {...field("society")} />
        </AppField>
        <div className="grid grid-cols-2 gap-3">
          <AppField label="Area" htmlFor="profile-area">
            <input required placeholder="e.g. Lalpur" {...field("area")} />
          </AppField>
          <AppField label="City" htmlFor="profile-city">
            <input required autoComplete="address-level2" placeholder="e.g. Ranchi" {...field("city")} />
          </AppField>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowOptionalFields((v) => !v)}
            aria-expanded={showOptionalFields}
            aria-controls="profile-optional-fields"
            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-ui-control px-2 text-ui-body font-semibold text-accent hover:bg-brand-peach focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ChevronDown className={"h-4 w-4 transition-transform duration-150 motion-reduce:transition-none " + (showOptionalFields ? "rotate-180" : "")} aria-hidden="true" />
            {showOptionalFields ? "Hide extra details" : "Add tower, floor or landmark"}
          </button>

          {showOptionalFields && (
            <div id="profile-optional-fields" className="mt-3 grid grid-cols-3 gap-3">
              <AppField label="Tower" htmlFor="profile-tower" optional>
                <input placeholder="B" {...field("tower")} />
              </AppField>
              <AppField label="Floor" htmlFor="profile-floor" optional>
                <input inputMode="numeric" placeholder="3" {...field("floor")} />
              </AppField>
              <AppField label="Landmark" htmlFor="profile-landmark" optional>
                <input placeholder="Gate 2" {...field("landmark")} />
              </AppField>
            </div>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-3 border-t border-line pt-5">
        <legend className="sr-only">Map pin</legend>
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 text-ui-body font-semibold text-ink">
            <MapPin className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            Map pin
          </p>
          {form.latitude != null && form.longitude != null && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${form.latitude},${form.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="-mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-ui-control px-2 text-ui-caption font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Check on Maps <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </div>
        <p className="text-ui-caption tabular-nums text-muted" aria-live="polite">
          {form.latitude != null && form.longitude != null
            ? `Pinned at ${form.latitude.toFixed(4)}, ${form.longitude.toFixed(4)}`
            : "No pin yet. A pin helps stores find your door."}
        </p>

        <AppButton variant="secondary" block icon={Crosshair} pending={locating} onClick={handleDetectLocation}>
          {locating ? "Finding you…" : "Use my current location"}
        </AppButton>

        <AppField label="Or paste a Google Maps link" htmlFor="profile-maps" optional>
          <input
            id="profile-maps"
            type="text"
            inputMode="url"
            value={mapsInput}
            onChange={(e) => handleMapsLinkChange(e.target.value)}
            placeholder="maps.app.goo.gl/… or 23.3739, 85.3342"
            className={inputClass()}
          />
        </AppField>
      </fieldset>

      <p className="text-ui-caption text-muted">Stores see your name, flat, phone and pin only after you order or subscribe.</p>

      <AppButton type="submit" block pending={pending}>
        {pending ? "Saving…" : "Save address"}
      </AppButton>
    </form>
  );
}
