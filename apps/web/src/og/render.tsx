/**
 * Link-preview (Open Graph) image renderer shared by the /api/og/* routes.
 *
 * Trust boundary: these routes are fetched by chat/link unfurl bots with any input. They read only
 * product data the site has already served (stored player/match analytics, map aggregates) over the
 * internal API — never the player-summary/season/mastery endpoints that resolve players or call
 * PUBG upstream — and fall back to a plain branded card whenever the data is missing.
 *
 * Satori/resvg reads only static TTF and PNG/JPEG/SVG, so fonts and map art come from the derived
 * files in public/og (tools/build_og_assets.py); images are passed as data URIs.
 */
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

import createClient from "openapi-fetch";
import { ImageResponse } from "next/og";
import { createTranslator } from "next-intl";
import type { ReactNode } from "react";

import type { paths } from "../../../../contracts/generated/api.d.ts";
import { fetchWithTimeout } from "@/api/client";
import { messageKey } from "@/i18n/messageKey";
import { resolveWeapon } from "@/v2/assets/registry";
import en from "@/messages/en.json";
import ko from "@/messages/ko.json";

export const OG_SIZE = { width: 1200, height: 630 } as const;
export type OgLocale = "ko" | "en";

const PUBLIC_DIR = join(process.cwd(), "public");
const FONT = (weight: number) => readFile(join(PUBLIC_DIR, "og", `Pretendard-OG-${weight}.ttf`));
const fonts = Promise.all([500, 700, 800].map(async (weight) => ({ name: "Pretendard", data: await FONT(weight), weight: weight as 500 | 700 | 800, style: "normal" as const })));

/** Product API on the compose network (the web container cannot reach /api/v1 through itself). */
export const ogApi = createClient<paths>({
  baseUrl: process.env.API_INTERNAL_URL || "http://127.0.0.1:8000",
  fetch: (input) => fetchWithTimeout(input, 4_000),
});

export const C = {
  canvas: "#0b0e10",
  steel1: "#12161a",
  steel2: "#191e23",
  steel3: "#232a30",
  edge: "rgba(255,255,255,0.07)",
  ink: "#eceae4",
  ink2: "#a7a9a4",
  ink3: "#878b86",
  signal: "#f2c230",
  signalInk: "#14110a",
  danger: "#ef5350",
  live: "#58c47c",
} as const;

/* ------------------------------------------------------------------ input */

export function ogLocale(value: string | null): OgLocale {
  return value === "en" ? "en" : "ko";
}

const PLATFORMS = new Set(["steam", "kakao", "psn", "xbox"]);
export function ogPlatform(value: string | null): string | null {
  return value && PLATFORMS.has(value) ? value : null;
}

/** PUBG nicknames are ASCII letters, digits, "-" and "_"; anything else is not rendered or looked up. */
export function ogPlayerName(value: string | null): string | null {
  return value && /^[A-Za-z0-9_-]{1,40}$/.test(value) ? value : null;
}

/** Telemetry item ids (Item_Weapon_HK416_C). */
export function ogItemId(value: string | null): string | null {
  return value && /^[A-Za-z0-9_]{1,80}$/.test(value) ? value : null;
}

const translators = {
  ko: createTranslator({ locale: "ko", messages: ko as Record<string, string> }),
  en: createTranslator({ locale: "en", messages: en as Record<string, string> }),
};

/** Translate the Korean source copy through the shared messages (same keys and ICU rules as the UI). */
export function tr(locale: OgLocale, text: string, values?: Record<string, string | number>): string {
  const t = translators[locale];
  const key = messageKey(text);
  return t.has(key) ? t(key, values) : values ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? "")) : text;
}

/* ----------------------------------------------------------------- assets */

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml" };

/** A public/ asset (registry src such as "/assets/weapons/X.png?v=…") as a data URI, or null. */
export async function asset(src: string | undefined): Promise<string | null> {
  if (!src) return null;
  const rel = normalize(src.split("?")[0]!.replace(/^\/+/, ""));
  const mime = MIME[extname(rel).toLowerCase()];
  if (!mime || rel.startsWith("..") || rel.includes(`${sep}..`)) return null;
  try {
    return `data:${mime};base64,${(await readFile(join(PUBLIC_DIR, rel))).toString("base64")}`;
  } catch {
    return null;
  }
}

/** A gun's official render flattened for the cards (public/og/weapons), else its small icon. */
export async function weaponImage(weaponId: string | null | undefined): Promise<string | null> {
  if (!weaponId) return null;
  const w = resolveWeapon(weaponId);
  const render = w.render?.src.replace(/^\/assets\/weapons\/rich\/([\w-]+)\.webp.*$/, "/og/weapons/$1.jpg");
  return (await asset(render)) ?? asset(w.icon?.src);
}

const BRAND_MARK =
  "data:image/svg+xml;base64," +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g transform="translate(-14.98 -14.98) scale(1.117)"><path fill="#f2c230" d="M30 18H196L226 48V168L128 238L30 168Z"/><path fill="#14110a" d="M128 41L153 66L128 91L103 66ZM120 112H150V196H106V126Z"/></g></svg>',
  ).toString("base64");

/* ----------------------------------------------------------------- layout */

/** 1200×630 card: a headline row, the subject, and the brand footer; `media` takes a full-height left column. */
export function Frame({ title, subtitle, media, children }: { title: string; subtitle?: string; media?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: C.canvas, color: C.ink, fontFamily: "Pretendard" }}>
      {media ? <div style={{ display: "flex", flexShrink: 0 }}>{media}</div> : null}
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, padding: media ? "44px 48px 40px" : "48px 56px 40px" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: media ? 48 : 54, fontWeight: 800, letterSpacing: -1, lineHeight: 1.1 }}>{title}</div>
          {subtitle ? <div style={{ display: "flex", marginTop: 10, fontSize: media ? 24 : 26, fontWeight: 500, color: C.ink2 }}>{subtitle}</div> : null}
        </div>
        <div style={{ display: "flex", flex: 1, minHeight: 0, marginTop: 28 }}>{children}</div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 24 }}>
          <img src={BRAND_MARK} width={34} height={34} alt="" />
          <div style={{ display: "flex", marginLeft: 12, fontSize: 24, fontWeight: 700 }}>PUBG Insight</div>
          <div style={{ display: "flex", marginLeft: "auto", fontSize: 22, fontWeight: 500, color: C.ink3 }}>pubginsight.com</div>
        </div>
      </div>
    </div>
  );
}

/** One label/value pair; the value is the visual weight. */
export function Stat({ label, value, tone, size = 44 }: { label: string; value: string; tone?: string; size?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", fontSize: 20, fontWeight: 500, color: C.ink3 }}>{label}</div>
      <div style={{ display: "flex", fontSize: size, fontWeight: 800, color: tone ?? C.ink, marginTop: 2 }}>{value}</div>
    </div>
  );
}

/* --------------------------------------------------------------- response */

export interface OgOptions {
  /** `?download=1`: served as an attachment with this file name. */
  download?: string | null;
  /** Data-backed card (cached longer) vs the branded fallback. */
  complete: boolean;
}

export async function ogResponse(element: ReactNode, { download, complete }: OgOptions): Promise<Response> {
  const headers: Record<string, string> = {
    "Cache-Control": complete ? "public, max-age=600, stale-while-revalidate=3600" : "public, max-age=60",
    "X-Content-Type-Options": "nosniff",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="${download.replace(/[^A-Za-z0-9_.-]/g, "_")}.png"`;
  return new ImageResponse(element as React.ReactElement, { ...OG_SIZE, fonts: await fonts, headers });
}

/** The card shown when the subject is unknown, not yet analysed, or the input is invalid. */
export function fallbackCard(locale: OgLocale, title?: string | null) {
  return (
    <Frame title={title ?? "PUBG Insight"} subtitle={tr(locale, "무기·파츠 분석, 맵 착지/사망 분포, 2D 리플레이")}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
        <img src={BRAND_MARK} width={220} height={220} alt="" />
      </div>
    </Frame>
  );
}

export function downloadName(url: URL, name: string): string | null {
  return url.searchParams.get("download") === "1" ? name : null;
}
