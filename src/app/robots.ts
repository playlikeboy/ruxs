import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/app-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Signed-in and private areas. Sign-in pages stay crawlable so their noindex is seen.
        disallow: [
          "/app/",
          "/c/",
          "/merchant-panel/",
          "/seller-portal/",
          "/admin/",
          "/onboarding",
          "/handler/",
          "/design-kit",
          "/api/",
        ],
      },
    ],
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
