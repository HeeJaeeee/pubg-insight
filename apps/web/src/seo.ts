/** Search-engine policy for page requests: which paths are indexable, their canonical/hreflang, which are noindex. */
export const SITE_ORIGIN = "https://pubginsight.com";

/** Locale-less paths that belong in search results (and the sitemap). */
export const INDEXABLE_PATHS = ["/", "/leaderboards", "/notices", "/patch-notes", "/weapons", "/compare", "/terms", "/privacy"] as const;

const PLAYER = /^\/players\/[^/]+\/[^/]+$/;
// account/auth utility pages (many ?next= variants) and per-match pages (unbounded, thin)
const NOINDEX = /^\/(login|signup|reset-password|verified|welcome|account|admin(\/.*)?|players\/[^/]+\/[^/]+\/matches\/.*)$/;

export function localizedUrl(base: string, locale: "ko" | "en"): string {
  if (locale === "ko") return `${SITE_ORIGIN}${base}`;
  return `${SITE_ORIGIN}/en${base === "/" ? "" : base}`;
}

export function seoHeaders(pathname: string, search: URLSearchParams): { link?: string; robots?: string } {
  const match = pathname.match(/^\/(en|ko)(\/.*)?$/);
  const locale = match?.[1] === "en" ? "en" : "ko";
  const base = ((match ? match[2] : pathname) || "/").replace(/(.)\/$/, "$1");
  const out: { link?: string; robots?: string } = {};
  const player = PLAYER.test(base);
  // ?view=detail is a second rendering of the same player: keep it out of the index
  if (NOINDEX.test(base) || (player && search.has("view"))) out.robots = "noindex";
  if (!NOINDEX.test(base) && ((INDEXABLE_PATHS as readonly string[]).includes(base) || player)) {
    const ko = localizedUrl(base, "ko");
    out.link = [
      `<${localizedUrl(base, locale)}>; rel="canonical"`,
      `<${ko}>; rel="alternate"; hreflang="ko"`,
      `<${localizedUrl(base, "en")}>; rel="alternate"; hreflang="en"`,
      `<${ko}>; rel="alternate"; hreflang="x-default"`,
    ].join(", ");
  }
  return out;
}
