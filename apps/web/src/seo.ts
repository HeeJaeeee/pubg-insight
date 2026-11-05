/** Search-engine policy for page requests: which paths are indexable, their canonical/hreflang, which are noindex. */
import type { Metadata } from "next";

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

const PUBLIC_COPY = {
  "/": {
    ko: ["PUBG Insight | 배틀그라운드 전적·무기·파츠 분석", "배틀그라운드 플레이어 전적과 최근 경기, 2D 리플레이, 무기·파츠별 성과와 맵 분포를 확인하세요."],
    en: ["PUBG Insight | Player Stats, Replays & Weapon Analytics", "Explore PUBG player stats, recent matches, 2D replays, weapon and attachment performance, and map distributions."],
  },
  "/leaderboards": {
    ko: ["플레이어 랭킹 | PUBG Insight", "배틀그라운드 지역별 경쟁전 플레이어 랭킹과 티어, 랭크 포인트를 확인하세요."],
    en: ["Player Leaderboards | PUBG Insight", "Browse regional PUBG ranked leaderboards, player tiers and rank points."],
  },
  "/weapons": {
    ko: ["무기 랭킹 | PUBG Insight", "이 사이트가 수집한 배틀그라운드 경기에서 총기 종류별 사용 표본과 킬·피해량 성과를 비교하세요."],
    en: ["Weapon Rankings | PUBG Insight", "Compare weapon usage samples, kills and damage by weapon class in PUBG matches collected by this site."],
  },
  "/notices": {
    ko: ["공지사항 | PUBG Insight", "PUBG Insight의 서비스 변경, 업데이트와 운영 공지사항을 확인하세요."],
    en: ["Notices | PUBG Insight", "Service updates and announcements from PUBG Insight. Notice content is available in Korean only."],
  },
  "/patch-notes": {
    ko: ["패치노트 | PUBG Insight", "배틀그라운드 공식 패치노트의 무기·파츠 변경과 버프·너프를 확인하세요."],
    en: ["Patch Notes | PUBG Insight", "Track weapon and attachment changes, buffs and nerfs from official PUBG patch notes."],
  },
} as const;

/** HTML metadata agrees with the existing HTTPS canonical/hreflang response headers. */
export function publicPageMetadata(path: keyof typeof PUBLIC_COPY, locale: string): Metadata {
  const language = locale === "en" ? "en" : "ko";
  const [title, description] = PUBLIC_COPY[path][language];
  const url = localizedUrl(path, language);
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: { ko: localizedUrl(path, "ko"), en: localizedUrl(path, "en"), "x-default": localizedUrl(path, "ko") },
    },
    openGraph: { title, description, url, siteName: "PUBG Insight", type: "website", locale: language === "en" ? "en_US" : "ko_KR" },
  };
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
