import type { MaintenanceState } from "@/maintenance/flag";

export type MaintenanceLocale = "ko" | "en";

const COPY = {
  ko: {
    title: "점검 중입니다",
    eyebrow: "시스템 점검",
    fallback: "서비스 안정화를 위한 점검을 진행하고 있습니다. 끝나는 대로 바로 이용하실 수 있습니다.",
    remaining: "예상 종료까지",
    clock: (time: string) => `${time} KST 종료 예정`,
    soon: "곧 다시 열립니다",
    units: { h: "시간", m: "분", s: "초" },
  },
  en: {
    title: "Under maintenance",
    eyebrow: "System maintenance",
    fallback: "We are carrying out maintenance to keep the service stable. It will reopen as soon as we are done.",
    remaining: "Back in",
    clock: (time: string) => `Expected back at ${time} KST`,
    soon: "Reopening shortly",
    units: { h: "h", m: "m", s: "s" },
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

// B1 Insignia, the same cut as the site header wordmark (v2/foundation/primitives.tsx).
const INSIGNIA =
  '<svg viewBox="30 18 196 220" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="M30 18H196L226 48V168L128 238L30 168Z M128 41L153 66L128 91L103 66Z M120 112H150V196H106V126Z"/><path class="cut" d="M128 41L153 66L128 91L103 66Z M120 112H150V196H106V126Z"/></svg>';

/**
 * One document that needs no app bundle: a static stylesheet, the lobby map behind a veil, the insignia wordmark,
 * the load screen's estimate plate (only when an end time is set) and a few lines of script that count down and
 * reload when the API reports the service is back. Without script or stylesheet it still reads as a plain dark page.
 */
export function renderMaintenanceHtml(locale: MaintenanceLocale, state: MaintenanceState): string {
  const copy = COPY[locale];
  const time = kstTime(state.until);
  const message = escapeHtml(state.message.trim() || copy.fallback);
  const until = time && state.until ? escapeHtml(state.until) : "";
  const units = JSON.stringify(copy.units);
  const soon = JSON.stringify(copy.soon);
  return `<!doctype html>
<html lang="${locale}" data-until="${until}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="dark"><meta name="theme-color" content="#0b0e10">
<title>${copy.title} | PUBG Insight</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts/maintenance/pretendard.css"><link rel="stylesheet" href="/fonts/maintenance/maintenance.css">
<style>body{margin:0;background:#0b0e10;color:#eceae4;font-family:system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}</style>
<noscript><meta http-equiv="refresh" content="120"></noscript></head>
<body><div class="scene" aria-hidden="true"></div><div class="veil" aria-hidden="true"></div>
<header><span class="brand">${INSIGNIA}<span><span class="thin">PUBG</span> INSIGHT</span></span></header>
<main>
<p class="eyebrow">${copy.eyebrow}</p>
<h1>${copy.title}</h1>
<p class="message">${message}</p>
${time ? `<section class="eta" id="eta" aria-live="off"><small>${copy.remaining}</small><strong id="eta-t">--</strong><time datetime="${until}">${copy.clock(time)}</time></section>` : ""}
</main>
<script>
(function(){
var U=${units},S=${soon},end=Date.parse(document.documentElement.getAttribute("data-until")||""),t=document.getElementById("eta-t");
function two(n){return n<10?"0"+n:""+n}
function tick(){if(!t||isNaN(end))return;var s=Math.max(0,Math.round((end-Date.now())/1000));
if(s===0){t.textContent=S;t.style.fontSize="clamp(28px,6vw,44px)";return}
var h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;
t.innerHTML=(h?h+"<span>"+U.h+"</span> "+two(m):m)+"<span>"+U.m+"</span> "+two(r)+"<span>"+U.s+"</span>"}
tick();setInterval(tick,1000);
function check(){fetch("/api/v1/maintenance",{cache:"no-store"}).then(function(r){return r.json()}).then(function(d){if(d&&d.enabled===false)location.reload()}).catch(function(){})}
setInterval(check,20000);
})();
</script>
</body></html>`;
}
