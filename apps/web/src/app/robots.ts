import type { MetadataRoute } from "next";

import { SITE_ORIGIN } from "@/seo";

/** Account and control pages no crawler has a reason to fetch (the logged-out forms are 40% of what one AI crawler requested). */
const ACCOUNT_PATHS = ["login", "signup", "reset-password", "verified", "welcome", "account", "admin"];

/**
 * Crawlers that collect text for model training or assistants. They get a delay and stay out of account pages; the
 * search engines keep the plain rules below. Honouring `Crawl-delay` is up to each crawler (Googlebot ignores it, so the
 * general rule is unchanged); the Cloudflare rate-limit rule is the enforcement layer.
 */
const AI_CRAWLERS = [
  "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "CCBot",
  "PerplexityBot", "Bytespider", "Amazonbot", "meta-externalagent", "Applebot-Extended", "cohere-ai", "Diffbot",
];

// noindex pages stay crawlable for search engines on purpose: a crawler must fetch them to read the noindex header
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: AI_CRAWLERS,
        allow: "/",
        disallow: ["/api/", ...ACCOUNT_PATHS.flatMap((path) => [`/${path}`, `/en/${path}`])],
        crawlDelay: 10,
      },
      { userAgent: "*", allow: "/", disallow: ["/api/"] },
    ],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
