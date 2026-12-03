import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/app-url";

/**
 * Public, indexable pages only. Everything under /app, /merchant-panel and the
 * other signed-in areas redirects to a sign-in page, so it is left out.
 */
const PUBLIC_ROUTES: { path: string; changeFrequency: "weekly" | "monthly" | "yearly"; priority: number }[] = [
  { path: "", changeFrequency: "weekly", priority: 1.0 },
  { path: "/for/kids", changeFrequency: "weekly", priority: 0.9 },
  { path: "/for/tiffin-services", changeFrequency: "monthly", priority: 0.8 },
  { path: "/for/water-suppliers", changeFrequency: "monthly", priority: 0.8 },
  { path: "/apply", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.6 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.5 },
  { path: "/refund-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/shipping-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: APP_URL + route.path,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
