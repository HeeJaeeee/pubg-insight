import type { MetadataRoute } from "next";

import { SITE_ORIGIN } from "@/seo";

// noindex pages stay crawlable on purpose: a crawler must fetch them to read the noindex header
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
