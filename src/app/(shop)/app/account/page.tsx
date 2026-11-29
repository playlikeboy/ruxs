import {
  Bell,
  CalendarCheck,
  CalendarClock,
  ChevronDown,
  Download,
  Dumbbell,
  LifeBuoy,
  MapPin,
  Package,
  ReceiptText,
  Shield,
  Store,
  Ticket,
  UsersRound,
  Vibrate,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { getMyLocation, getMyProfile } from "@/features/consumer/queries";
import { ProfileForm } from "@/features/consumer/components/profile-form";
import { SignOutButton } from "@/features/consumer/components/sign-out-button";
import { NotificationSettings } from "@/features/notifications/components/notification-settings";
import { getMyNotificationPreferences } from "@/features/notifications/actions";
import { InstallAppPrompt } from "@/components/pwa/install-app-prompt";
import { TapFeedbackSwitch } from "@/components/ui/tap-feedback";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { IdentityRow, SettingsScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { ListGroup, ListRow } from "@/components/app-ui/list-row";
import { Avatar } from "@/components/app-ui/thumb";
import { actionClass } from "@/components/app-ui/tone";

export const metadata = { title: "Account" };

/** Everything the household has with RUXs, in one list (APP_DESIGN_SYSTEM §7 D). */
const ACTIVITY: { href: string; title: string; sub: string; icon: LucideIcon }[] = [
  { href: "/app/orders", title: "Orders", sub: "One-time orders from local stores", icon: ReceiptText },
  { href: "/app/plans", title: "Plans and bills", sub: "Daily deliveries, skips and dues", icon: CalendarCheck },
  { href: "/app/kids/bookings", title: "Class bookings", sub: "Kids classes and workshops", icon: CalendarClock },
  { href: "/app/kids/children", title: "Children", sub: "Ages and names for bookings", icon: UsersRound },
  { href: "/app/kids/passes", title: "Passes", sub: "Class packs and sessions left", icon: Ticket },
  { href: "/app/kids/shop/orders", title: "RUXs Store orders", sub: "Toys, kits and books", icon: Package },
  { href: "/app/bookings", title: "Sessions", sub: "Trainers, physio and other services", icon: Dumbbell },
];

function num(v: string | undefined): number | null {
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/**
 * A settings row that opens in place (native <details>, works without JS).
 * Composed locally: the kit's ListRow is a link or static row, not a disclosure.
 */
function DisclosureRow({ title, sub, icon: Icon, open, children }: { title: string; sub?: string; icon: LucideIcon; open?: boolean; children: ReactNode }) {
  return (
    <li>
      <details className="group" open={open}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-sunken text-brand-deep" aria-hidden="true">
            <Icon className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ui-body font-semibold text-ink">{title}</span>
            {sub && <span className="block truncate text-ui-caption text-muted">{sub}</span>}
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-150 ease-ui group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="border-t border-line px-4 pb-5 pt-4">{children}</div>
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
  const name = defaults.name || "Welcome";
  const addressLine = profile ? [profile.flat, profile.society, profile.area, profile.city].filter(Boolean).join(", ") : "Add where we deliver";
  const identitySub = user.primaryEmail ?? (profile ? `+91 ${defaults.phone}` : undefined);

  return (
    <SettingsScreen
      header={next ? <ScreenHeader title="Account" back={next} /> : <ScreenHeader size="large" title="Account" />}
      identity={<IdentityRow avatar={<Avatar name={defaults.name || user.primaryEmail || "?"} />} name={name} sub={identitySub} />}
    >
      <Section title="Your activity">
        <ListGroup label="Your activity">
          {ACTIVITY.map((a) => (
            <ListRow key={a.href} href={a.href} title={a.title} sub={a.sub} icon={a.icon} />
          ))}
        </ListGroup>
      </Section>

      <Section title="Settings">
        <ListGroup label="Settings">
          <DisclosureRow title="Delivery address" sub={addressLine} icon={MapPin} open={!profile || Boolean(next)}>
            <ProfileForm defaults={defaults} next={next} />
          </DisclosureRow>
          <DisclosureRow title="Notifications" sub="Email and device alerts" icon={Bell}>
            <NotificationSettings initial={notificationPrefs} userEmail={user.primaryEmail} />
          </DisclosureRow>
          <DisclosureRow title="Install the app" sub="Open RUXs from your home screen" icon={Download}>
            <InstallAppPrompt variant="card" />
          </DisclosureRow>
          <li className="flex items-center gap-3 px-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control bg-sunken text-brand-deep" aria-hidden="true">
              <Vibrate className="h-5 w-5" strokeWidth={1.9} />
            </span>
            <div className="min-w-0 flex-1">
              <TapFeedbackSwitch appearance="row" />
            </div>
          </li>
        </ListGroup>
      </Section>

      <Section title="Help">
        <ListGroup label="Help">
          <ListRow href="/app/tickets" title="Help and support" sub="Report a problem or ask a question" icon={LifeBuoy} />
          <ListRow href="/privacy" title="Privacy" icon={Shield} />
          <ListRow href="/merchant-panel/sign-in" title="For businesses" sub="Sign in to the merchant panel" icon={Store} />
        </ListGroup>
      </Section>

      <SignOutButton className={actionClass("daily", "danger", "w-full")} />
    </SettingsScreen>
  );
}
