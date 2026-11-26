import { CalendarCheck, CalendarClock, ChevronDown, LifeBuoy, ReceiptIndianRupee, Shield, Store, Ticket, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { getMyLocation, getMyProfile } from "@/features/consumer/queries";
import { ProfileForm } from "@/features/consumer/components/profile-form";
import { SignOutButton } from "@/features/consumer/components/sign-out-button";
import { NotificationSettings } from "@/features/notifications/components/notification-settings";
import { getMyNotificationPreferences } from "@/features/notifications/actions";
import { InstallAppPrompt } from "@/components/pwa/install-app-prompt";
import { TapFeedbackSwitch } from "@/components/ui/tap-feedback";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Account" };

const ACTIVITY = [
  { href: "/app/orders", title: "Orders", icon: ReceiptIndianRupee },
  { href: "/app/plans", title: "Plans & bills", icon: CalendarCheck },
  { href: "/app/kids/bookings", title: "Bookings", icon: CalendarClock },
  { href: "/app/kids/children", title: "Children", icon: UsersRound },
  { href: "/app/kids/passes", title: "Passes", icon: Ticket },
];

function num(v: string | undefined): number | null {
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** A settings row that opens in place (native <details>, works without JS). */
function DisclosureRow({ title, sub, open, children }: { title: string; sub?: string; open?: boolean; children: ReactNode }) {
  return (
    <li>
      <details className="group" open={open}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors hover:bg-app-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-snug text-ink">{title}</span>
            {sub && <span className="block truncate text-[13px] leading-snug text-muted">{sub}</span>}
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="px-4 pb-5 pt-1">{children}</div>
      </details>
    </li>
  );
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; area?: string; city?: string; lat?: string; lng?: string }>;
}) {
  const sp = await searchParams;
  const [{ user, profile }, location, notificationPrefs] = await Promise.all([
    getMyProfile(),
    getMyLocation(),
    getMyNotificationPreferences(),
  ]);
  const gps = location.source === "gps" ? location : null;
  const next = sp.next?.startsWith("/app") ? sp.next : undefined;

  const defaults = {
    name: profile?.name ?? user.displayName ?? "",
    phone: profile?.phone.replace(/^\+91/, "") ?? "",
    society: profile?.society ?? "",
    tower: profile?.tower ?? "",
    floor: profile?.floor ?? "",
    flat: profile?.flat ?? "",
    landmark: profile?.landmark ?? "",
    area: profile?.area ?? sp.area?.slice(0, 80) ?? "",
    city: profile?.city ?? sp.city?.slice(0, 60) ?? "",
    latitude: profile?.latitude ?? num(sp.lat) ?? gps?.latitude ?? null,
    longitude: profile?.longitude ?? num(sp.lng) ?? gps?.longitude ?? null,
  };
  const addressLine = profile ? [profile.flat, profile.society, profile.area, profile.city].filter(Boolean).join(", ") : "Not added yet";

  return (
    <div className="pb-10">
      {next ? <ScreenHeader title="Account" back={next} /> : <ScreenHeader size="large" title="Account" />}

      <div className="space-y-8 px-4 pt-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-[17px] font-bold text-white" aria-hidden="true">
            {(defaults.name || user.primaryEmail || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold leading-tight text-ink">{defaults.name || "Welcome"}</p>
            {user.primaryEmail && <p className="truncate text-[13px] text-muted">{user.primaryEmail}</p>}
          </div>
        </div>

        <Section title="Your activity">
          <ListGroup label="Your activity">
            {ACTIVITY.map((a) => (
              <ListRow key={a.href} href={a.href} title={a.title} icon={a.icon} />
            ))}
          </ListGroup>
        </Section>

        <Section title="Settings">
          <ListGroup label="Settings">
            <DisclosureRow title="Delivery address" sub={addressLine} open={!profile || Boolean(next)}>
              <ProfileForm defaults={defaults} next={next} />
            </DisclosureRow>
            <DisclosureRow title="Notifications">
              <NotificationSettings initial={notificationPrefs} userEmail={user.primaryEmail} />
            </DisclosureRow>
            <li className="px-4 py-1">
              <TapFeedbackSwitch />
            </li>
          </ListGroup>
          <InstallAppPrompt variant="card" />
        </Section>

        <Section title="More">
          <ListGroup label="More">
            <ListRow href="/app/tickets" title="Help and support" icon={LifeBuoy} />
            <ListRow href="/privacy" title="Privacy" icon={Shield} />
            <ListRow href="/merchant-panel/sign-in" title="For businesses" sub="Sign in to the merchant panel" icon={Store} />
          </ListGroup>
        </Section>

        <SignOutButton className={actionClass("daily", "secondary", "w-full")} />
      </div>
    </div>
  );
}
