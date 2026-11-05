import type { Metadata } from "next";

import { OG_SIZE, tr, type OgLocale } from "@/og/shared";

/**
 * Unfurl bots (Discord) cache an og:image by its URL, not the page URL: a stand-in they once received sticks to it.
 * Bump this to make every link preview fetch its card again.
 */
export const OG_CARD_VERSION = "2";

/** Page title + link preview pointing at an /api/og image (child openGraph replaces the root one, so siteName is repeated). */
export function shareMetadata(locale: string, title: string, description: string, image: string): Metadata {
  const lang: OgLocale = locale === "en" ? "en" : "ko";
  const full = `${title} | PUBG Insight`;
  const desc = tr(lang, description);
  const versioned = `${image}${image.includes("?") ? "&" : "?"}v=${OG_CARD_VERSION}`;
  const images = [{ url: versioned, ...OG_SIZE, alt: full }];
  return {
    title: full,
    description: desc,
    openGraph: { siteName: "PUBG Insight", type: "website", title: full, description: desc, images },
    twitter: { card: "summary_large_image", title: full, description: desc, images },
  };
}
