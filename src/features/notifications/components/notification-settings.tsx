"use client";

import { useState, useTransition, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Bell, Check, Mail, Send, Smartphone } from "lucide-react";
import {
  sendTestNotificationEmail,
  updateNotificationPreferences,
} from "@/features/notifications/actions";
import { Pill } from "@/components/app-ui/pill";
import { actionClass } from "@/components/app-ui/tone";
import type { NotificationPreferences } from "@/features/notifications/types";

type EmailPrefKey = "emailOrders" | "emailPlans" | "emailBills" | "emailReviews";

const EMAIL_TOGGLES: { key: EmailPrefKey; title: string; detail: string }[] = [
  { key: "emailOrders", title: "Orders and deliveries", detail: "Confirmed, being prepared, on the way, delivered" },
  { key: "emailPlans", title: "Plans and skips", detail: "When you take a day off or resume" },
  { key: "emailBills", title: "Bills and receipts", detail: "Monthly statements and payment receipts" },
  { key: "emailReviews", title: "Review replies", detail: "When a store replies to your review" },
];

/** Shows a local notification; some mobile browsers only allow this through the service worker. */
function showLocalNotification(title: string, body: string) {
  try {
    new window.Notification(title, { body, icon: "/icon" });
    return true;
  } catch {
    return false;
  }
}

function subscribePush() {
  return () => {};
}

function getPushSnapshot(): "granted" | "denied" | "default" | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return window.Notification.permission;
}

function getServerPushSnapshot(): "granted" | "denied" | "default" | "unsupported" {
  return "default";
}

export function NotificationSettings({
  initial,
  userEmail,
}: {
  initial: NotificationPreferences;
  userEmail?: string | null;
}) {
  const [prefs, setPrefs] = useState({
    emailOrders: initial.emailOrders,
    emailPlans: initial.emailPlans,
    emailBills: initial.emailBills,
    emailReviews: initial.emailReviews,
    pwaPush: initial.pwaPush,
  });

  const [pending, startTransition] = useTransition();
  const [testingEmail, setTestingEmail] = useState(false);
  const [pushOverride, setPushOverride] = useState<"granted" | "denied" | "default" | "unsupported" | null>(null);
  const browserPushStatus = useSyncExternalStore(subscribePush, getPushSnapshot, getServerPushSnapshot);
  const pushStatus = pushOverride ?? browserPushStatus;

  const handleToggle = (key: EmailPrefKey) => {
    const previous = prefs;
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    startTransition(async () => {
      try {
        const res = await updateNotificationPreferences(updated);
        if (!res.ok) throw new Error(res.error);
        toast.success("Preferences updated");
      } catch {
        setPrefs(previous);
        toast.error("Couldn't save that change. Please try again.");
      }
    });
  };

  const handleRequestPush = async () => {
    if (!("Notification" in window)) {
      toast.error("Notifications are not supported in this browser");
      return;
    }

    try {
      const permission = await window.Notification.requestPermission();
      setPushOverride(permission);
      if (permission === "granted") {
        toast.success("Device notifications enabled");
        showLocalNotification("RUXs notifications enabled", "You will now receive timely updates for your daily deliveries and orders.");
      } else if (permission === "denied") {
        toast.error("Notifications are blocked. Allow them for this site in your browser settings.");
      }
    } catch {
      toast.error("Could not request notification permissions");
    }
  };

  const handleTestEmail = async () => {
    if (!userEmail) {
      toast.error("Add an email address to your account first.");
      return;
    }
    setTestingEmail(true);
    try {
      const res = await sendTestNotificationEmail();
      if (res.ok) {
        toast.success(`Test email sent to ${userEmail}. Check your inbox.`);
      } else {
        toast.error(res.error || "Failed to send test email");
      }
    } catch {
      toast.error("Could not send the test email. Please try again.");
    } finally {
      setTestingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      <section aria-labelledby="notif-email" className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Mail className="h-5 w-5 shrink-0 text-brand-deep" aria-hidden="true" />
            <h3 id="notif-email" className="text-ui-body font-semibold text-ink">
              Email
            </h3>
          </div>
          {userEmail && (
            <button
              type="button"
              disabled={testingEmail}
              aria-busy={testingEmail || undefined}
              onClick={handleTestEmail}
              className={actionClass("daily", "quiet", "-mr-2 shrink-0 px-2", "sm")}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {testingEmail ? "Sending…" : "Send a test"}
            </button>
          )}
        </div>

        <ul role="list" className="divide-y divide-line">
          {EMAIL_TOGGLES.map((t) => (
            <li key={t.key} className="flex min-h-14 items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p id={`pref-${t.key}`} className="text-ui-body text-ink">
                  {t.title}
                </p>
                <p id={`pref-${t.key}-desc`} className="text-ui-caption text-muted">
                  {t.detail}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs[t.key]}
                aria-labelledby={`pref-${t.key}`}
                aria-describedby={`pref-${t.key}-desc`}
                disabled={pending}
                onClick={() => handleToggle(t.key)}
                className="group/switch -mr-1 flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-70"
              >
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-150 ${prefs[t.key] ? "bg-brand-deep" : "bg-line"}`}
                >
                  <span
                    className={`inline-block h-6 w-6 rounded-full bg-white transition-transform duration-150 ease-ui motion-reduce:transition-none ${
                      prefs[t.key] ? "translate-x-[22px]" : "translate-x-0.5"
                    }`}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="notif-device" className="space-y-3 border-t border-line pt-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Smartphone className="h-5 w-5 shrink-0 text-brand-deep" aria-hidden="true" />
            <div className="min-w-0">
              <h3 id="notif-device" className="text-ui-body font-semibold text-ink">
                This device
              </h3>
              <p className="text-ui-caption text-muted">Alerts on your phone or computer</p>
            </div>
          </div>
          {pushStatus === "granted" ? (
            <Pill tone="good" icon={Check}>
              On
            </Pill>
          ) : pushStatus === "unsupported" ? (
            <Pill tone="neutral">Not supported</Pill>
          ) : (
            <button type="button" onClick={handleRequestPush} className={actionClass("daily", "secondary", "shrink-0", "sm")}>
              <Bell className="h-4 w-4" aria-hidden="true" /> Turn on
            </button>
          )}
        </div>

        {pushStatus === "granted" && (
          <button
            type="button"
            onClick={() => {
              if (showLocalNotification("RUXs test notification", "Push notifications are working on this device.")) {
                toast.success("Device notification sent");
              } else {
                toast.error("This browser can't show a test notification here.");
              }
            }}
            className={actionClass("daily", "quiet", "-ml-2 px-2", "sm")}
          >
            Send a test alert
          </button>
        )}
      </section>
    </div>
  );
}
