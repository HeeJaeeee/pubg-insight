/** Search-engine policy for page requests: which paths are indexable, their canonical/hreflang, which are noindex. */
import type { Metadata } from "next";
import { mapKeyFromSlug, mapSlug } from "@/v2/assets/registry";
import { parseCompareTokens } from "@/v2/model/compare";

export const SITE_ORIGIN = "https://pubginsight.com";

/** Locale-less paths that belong in search results (and the sitemap). */
export const INDEXABLE_PATHS = ["/", "/leaderboards", "/notices", "/patch-notes", "/weapons", "/compare", "/terms", "/privacy"] as const;

const PLAYER = /^\/players\/(steam|kakao|xbox|psn)\/[^/]+$/;
const MATCH = /^\/players\/(steam|kakao|xbox|psn)\/[^/]+\/matches\/[^/]+$/;
// Login/signup are authentication forms; the remaining exclusions are private or token utilities.
const NOINDEX = /^\/(login|signup|reset-password|verified|welcome|account|admin(\/.*)?)$/;
const LAB = /^\/lab(?:\/(assets|compare|foundation|home|leaderboard|match|player))?$/;
const SHARD = /^(?:pc-(?:as|kakao|sea|na|eu|ru|sa)|psn-(?:na|eu)|xbox-(?:na|eu|sa))$/;

function route(pathname: string) {
  const match = pathname.match(/^\/(en|ko)(\/.*)?$/);
  const locale = match?.[1] === "en" ? "en" : "ko";
  let base = ((match ? match[2] : pathname) || "/").replace(/(.)\/$/, "$1");
  const map = base.match(/^\/maps\/([^/]+)$/);
  if (map) {
    const key = mapKeyFromSlug(map[1]!);
    if (key) base = `/maps/${mapSlug(key)}`;
  }
  return { base, locale } as const;
}

/** Only content identity is forwarded to metadata; auth tokens and control state stay out. */
export function canonicalSearchParams(pathname: string, search: URLSearchParams): URLSearchParams {
  const { base } = route(pathname);
  const query = new URLSearchParams();
  if (PLAYER.test(base) && search.get("view") === "detail") query.set("view", "detail");
  if (base === "/compare") {
    for (const target of parseCompareTokens(search.getAll("p"))) query.append("p", `${target.platform}:${target.playerName}`);
  }
  const shard = search.get("shard");
  if (base === "/leaderboards" && shard && SHARD.test(shard)) query.set("shard", shard);
  return query;
}

function canonicalUrls(pathname: string, search: URLSearchParams) {
  const { base, locale } = route(pathname);
  const map = base.match(/^\/maps\/([^/]+)$/);
  if (!((INDEXABLE_PATHS as readonly string[]).includes(base) || PLAYER.test(base) || MATCH.test(base) || NOINDEX.test(base) || LAB.test(base) || (map && mapKeyFromSlug(map[1]!)))) return null;
  const query = canonicalSearchParams(pathname, search).toString();
  const suffix = query ? `?${query}` : "";
  const ko = `${localizedUrl(base, "ko")}${suffix}`;
  const en = `${localizedUrl(base, "en")}${suffix}`;
  return { canonical: locale === "en" ? en : ko, ko, en };
}

/** The HTML and response header use exactly the same locale and query normalization. */
export function canonicalMetadata(pathname: string, search = new URLSearchParams()): Metadata {
  const urls = canonicalUrls(pathname, search);
  return urls ? { alternates: { canonical: urls.canonical, languages: { ko: urls.ko, en: urls.en, "x-default": urls.ko } } } : {};
}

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

const UTILITY_COPY = {
  "/login": { ko: ["로그인", "PUBG Insight 계정에 로그인하세요."], en: ["Log In", "Log in to your PUBG Insight account."] },
  "/signup": { ko: ["회원가입", "PUBG Insight 계정을 만들고 플레이어와 경기 기록을 관리하세요."], en: ["Sign Up", "Create a PUBG Insight account to manage players and match records."] },
  "/reset-password": { ko: ["비밀번호 재설정", "PUBG Insight 계정의 비밀번호를 재설정하세요."], en: ["Reset Password", "Reset the password for your PUBG Insight account."] },
  "/verified": { ko: ["이메일 인증", "PUBG Insight 계정의 이메일 인증 결과를 확인하세요."], en: ["Email Verification", "Check email verification for your PUBG Insight account."] },
  "/welcome": { ko: ["계정 설정", "PUBG Insight 계정 설정을 완료하세요."], en: ["Account Setup", "Complete your PUBG Insight account setup."] },
  "/account": { ko: ["내 계정", "PUBG Insight 프로필과 즐겨찾기, 로그인 기기를 관리하세요."], en: ["My Account", "Manage your PUBG Insight profile, favorites and signed-in devices."] },
  "/admin": { ko: ["운영 현황", "PUBG Insight 관리자 운영 현황 페이지입니다."], en: ["Operations Overview", "PUBG Insight administrator operations overview."] },
  "/admin/users": { ko: ["회원 관리", "PUBG Insight 관리자 회원 관리 페이지입니다."], en: ["User Administration", "PUBG Insight administrator user management."] },
  "/admin/notices": { ko: ["공지사항 관리", "PUBG Insight 관리자 공지사항 관리 페이지입니다."], en: ["Notice Administration", "PUBG Insight administrator notice management."] },
  "/admin/patch-notes": { ko: ["패치노트 관리", "PUBG Insight 관리자 패치노트 검토 페이지입니다."], en: ["Patch Note Administration", "PUBG Insight administrator patch note review."] },
  "/admin/maintenance": { ko: ["점검 관리", "PUBG Insight 관리자 점검 관리 페이지입니다."], en: ["Maintenance Administration", "PUBG Insight administrator maintenance control."] },
  "/terms": { ko: ["이용약관", "PUBG Insight 서비스 이용약관을 확인하세요."], en: ["Terms of Service", "Read the terms of service for PUBG Insight."] },
  "/privacy": { ko: ["개인정보 처리방침", "PUBG Insight의 개인정보 수집과 이용, 보호 방침을 확인하세요."], en: ["Privacy Policy", "Read how PUBG Insight collects, uses and protects personal information."] },
  "/compare": { ko: ["플레이어 비교", "배틀그라운드 플레이어의 시즌 전적과 최근 경기, 무기 성과를 비교하세요."], en: ["Player Comparison", "Compare PUBG player season stats, recent matches and weapon performance."] },
} as const;

/** Route-level defaults inherit into client forms and legal pages without touching share cards. */
export function fallbackPageMetadata(pathname: string, search = new URLSearchParams()): Metadata {
  const { base, locale } = route(pathname);
  const copy = UTILITY_COPY[base as keyof typeof UTILITY_COPY]?.[locale];
  return { ...canonicalMetadata(pathname, search), ...(copy ? { title: `${copy[0]} | PUBG Insight`, description: copy[1] } : {}) };
}

/** HTML metadata agrees with the existing HTTPS canonical/hreflang response headers. */
export function publicPageMetadata(path: keyof typeof PUBLIC_COPY, locale: string, search = new URLSearchParams()): Metadata {
  const language = locale === "en" ? "en" : "ko";
  const [title, description] = PUBLIC_COPY[path][language];
  const pathname = language === "en" ? `/en${path === "/" ? "" : path}` : path;
  const url = canonicalUrls(pathname, search)!.canonical;
  return {
    title,
    description,
    ...canonicalMetadata(pathname, search),
    openGraph: { title, description, url, siteName: "PUBG Insight", type: "website", locale: language === "en" ? "en_US" : "ko_KR" },
  };
}

export function seoHeaders(pathname: string, search: URLSearchParams): { link?: string; robots?: string } {
  const { base } = route(pathname);
  const out: { link?: string; robots?: string } = {};
  if (NOINDEX.test(base)) out.robots = "noindex";
  const urls = canonicalUrls(pathname, search);
  if (urls) {
    out.link = [
      `<${urls.canonical}>; rel="canonical"`,
      `<${urls.ko}>; rel="alternate"; hreflang="ko"`,
      `<${urls.en}>; rel="alternate"; hreflang="en"`,
      `<${urls.ko}>; rel="alternate"; hreflang="x-default"`,
    ].join(", ");
  }
  return out;
}
