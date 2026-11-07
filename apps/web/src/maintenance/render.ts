import type { MaintenanceState } from "@/maintenance/flag";

export type MaintenanceLocale = "ko" | "en";

const COPY = {
  ko: {
    title: "점검 중입니다",
    fallback: "서비스 안정화를 위한 점검을 진행하고 있습니다.",
    until: (time: string) => `예상 종료 ${time} KST`,
  },
  en: {
    title: "Under maintenance",
    fallback: "We are carrying out maintenance to keep the service stable.",
    until: (time: string) => `Expected back at ${time} KST`,
  },
} as const;

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export function localeFor(pathname: string, acceptLanguage: string | null): MaintenanceLocale {
  if (/^\/en(\/|$)/.test(pathname)) return "en";
  if (/^\/ko(\/|$)/.test(pathname)) return "ko";
  return /^\s*en/i.test(acceptLanguage ?? "") ? "en" : "ko";
}

/** "HH:MM" in Korea time, or null when the end time is missing or unreadable. */
export function kstTime(until: string | null): string | null {
  if (!until) return null;
  const at = new Date(until);
  if (Number.isNaN(at.getTime())) return null;
  const kst = new Date(at.getTime() + 9 * 3_600_000);
  return `${String(kst.getUTCHours()).padStart(2, "0")}:${String(kst.getUTCMinutes()).padStart(2, "0")}`;
}

export function retryAfterSeconds(until: string | null, now = Date.now()): number {
  const at = until ? new Date(until).getTime() : NaN;
  const seconds = Number.isNaN(at) ? 300 : Math.round((at - now) / 1000);
  return Math.max(30, Math.min(seconds, 1800));
}

/**
 * One self-contained document (inline CSS, no script, no chunks) so it renders even when bundles are unreachable.
 * Design: the site's dark canvas, brand mark, one heading, one sentence, an end time only when one is set.
 */
export function renderMaintenanceHtml(locale: MaintenanceLocale, state: MaintenanceState): string {
  const copy = COPY[locale];
  const time = kstTime(state.until);
  const message = escapeHtml(state.message.trim() || copy.fallback);
  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="dark"><title>${copy.title} | PUBG Insight</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;grid-template-rows:auto 1fr;background:#0b0e10;color:#eceae4;font-family:"Pretendard Variable",Pretendard,system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;word-break:keep-all;overflow-wrap:break-word}
header{padding:20px 24px;font-weight:800;letter-spacing:.08em;font-size:15px;box-shadow:inset 0 -1px 0 rgb(255 255 255/7%)}
header span{color:#f2c230}
main{display:grid;align-content:center;gap:16px;width:min(560px,100% - 48px);margin:0 auto;padding:48px 0 96px}
main::before{content:"";width:48px;height:3px;background:#f2c230}
h1{margin:0;font-size:clamp(28px,6vw,40px);line-height:1.2}
p{margin:0;color:#a7a9a4;font-size:16px;line-height:1.7}
time{color:#eceae4;font-size:14px}
</style></head>
<body><header>PUBG <span>INSIGHT</span></header>
<main><h1>${copy.title}</h1><p>${message}</p>${time ? `<time>${copy.until(time)}</time>` : ""}</main></body></html>`;
}
