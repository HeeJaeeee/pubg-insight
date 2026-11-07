/**
 * Link-preview (Open Graph) image renderer shared by the /api/og/* routes.
 *
 * Trust boundary: these routes are fetched by chat/link unfurl bots with any input. They read only
 * stored product data (player weapon/attachment analytics, recent match headers, match documents,
 * map aggregates) over the internal API — never the player-summary/season/ranked/mastery endpoints
 * that resolve unknown players — and fall back to a plain branded card whenever data is missing.
 * Upstream work stays bounded to already-stored players and matches: the recent-matches read may
 * queue a stats backfill for stored headers, and a match read queues a stored header-only match,
 * exactly as opening those pages does.
 *
 * Satori/resvg reads only static TTF and PNG/JPEG/SVG, so fonts and map art come from the derived
 * files in public/og (tools/build_og_assets.py); images are passed as data URIs.
 */
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { crc32, deflateSync } from "node:zlib";

import createClient from "openapi-fetch";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";

import type { paths } from "../../../../contracts/generated/api.d.ts";
import { fetchWithTimeout } from "@/api/client";
import { resolveWeapon } from "@/v2/assets/registry";
import { OG_SIZE, tr, type OgLocale } from "@/og/shared";

export * from "@/og/shared";

const PUBLIC_DIR = join(process.cwd(), "public");
const FONT = (weight: number) => readFile(join(PUBLIC_DIR, "og", `Pretendard-OG-${weight}.ttf`));
let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 700 | 800; style: "normal" }[]> | null = null;
/** Loaded on the first card (not at import) and retried after a failed read. */
function loadFonts() {
  fonts ??= Promise.all([500, 700, 800].map(async (weight) => ({ name: "Pretendard", data: await FONT(weight), weight: weight as 500 | 700 | 800, style: "normal" as const }))).catch((error) => {
    fonts = null;
    throw error;
  });
  return fonts;
}

/**
 * Product API on the compose network (the web container cannot reach /api/v1 through itself). The API's
 * abuse control keys on the X-Real-IP that Apache sets; it is forwarded from the incoming request so
 * each unfurl bot keeps its own rate-limit bucket (no header -> the API refuses -> fallback card).
 */
export function ogApi(request: Request) {
  const ip = request.headers.get("x-real-ip")?.trim();
  return createClient<paths>({
    baseUrl: process.env.API_INTERNAL_URL || "http://127.0.0.1:8000",
    // analytics for a cold player can take several seconds; one retry covers an API restart or a busy moment
    fetch: async (input) => {
      try {
        const first = await fetchWithTimeout(input.clone(), 10_000);
        if (first.status < 500 && first.status !== 429) return first;
      } catch {
        /* retry below */
      }
      return fetchWithTimeout(input, 10_000);
    },
    headers: ip && /^[0-9a-fA-F.:]{2,45}$/.test(ip) ? { "x-real-ip": ip } : {},
  });
}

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

/** A part's icon: the PNG under /assets/attachments, else the PNG copy of the registry's webp art (public/og/icons). */
export async function attachmentImage(rawId: string, iconSrc: string | undefined): Promise<string | null> {
  const png = await asset(`/assets/attachments/${rawId}.png`);
  if (png) return png;
  const copy = iconSrc?.replace(/^\/assets\/v2\/(Item\/Attachment|catalog\/add-on)\/([\w.-]+)\.webp.*$/, "/og/icons/$1/$2.png");
  return copy && copy !== iconSrc ? asset(copy) : null;
}

/**
 * Square RGBA PNG (data URI): a dimming veil plus filled cells, painted with source-over in a byte buffer.
 * One raster instead of ~2-3k SVG rects keeps Satori/resvg memory flat (the rect version OOM-killed the web container).
 */
export function densityLayer(cells: readonly { x: number; y: number; size: number; alpha: number }[], view: number, px: number, rgb: readonly [number, number, number], veil: { rgb: readonly [number, number, number]; alpha: number }): string {
  const buf = Buffer.alloc(px * px * 4);
  for (let i = 0; i < px * px; i++) buf.set([veil.rgb[0], veil.rgb[1], veil.rgb[2], Math.round(veil.alpha * 255)], i * 4);
  const k = px / view;
  for (const c of cells) {
    // rounded edges tile exactly: neighbouring cells never overlap (no double-blended seams)
    const x0 = Math.max(0, Math.round(c.x * k)), x1 = Math.min(px, Math.round((c.x + c.size) * k));
    const y0 = Math.max(0, Math.round(c.y * k)), y1 = Math.min(px, Math.round((c.y + c.size) * k));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const o = (y * px + x) * 4;
        const da = buf[o + 3]! / 255, a = c.alpha + da * (1 - c.alpha);
        for (let ch = 0; ch < 3; ch++) buf[o + ch] = Math.round((rgb[ch]! * c.alpha + buf[o + ch]! * da * (1 - c.alpha)) / (a || 1));
        buf[o + 3] = Math.round(a * 255);
      }
    }
  }
  const raw = Buffer.alloc(px * (px * 4 + 1));
  for (let y = 0; y < px; y++) buf.copy(raw, y * (px * 4 + 1) + 1, y * px * 4, (y + 1) * px * 4);
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "latin1");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px, 0);
  ihdr.writeUInt32BE(px, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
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
          <div style={{ display: "flex", marginLeft: 12, fontSize: 24 }}>
            <span style={{ fontWeight: 500, color: C.ink2 }}>PUBG</span>
            <span style={{ fontWeight: 700, marginLeft: 8 }}>INSIGHT</span>
          </div>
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
  /** Card identity (see `ogKey`): a complete card is remembered, and an incomplete one is replaced by it. */
  key?: string;
  /** The data could not be read (API error, not "no data"): with no remembered card answer 503, never a branded stand-in. */
  transient?: boolean;
}

/** Same subject, same card: the URL without the download flag. */
export function ogKey(url: URL): string {
  const u = new URL(url.href);
  u.searchParams.delete("download");
  return u.pathname + u.search;
}

// Link-unfurl bots (Discord) cache whatever image they last got; a transient API failure used to replace a good card
// with the empty branded one. Keep the last data-backed PNG per card and serve it while the data is unavailable.
const LAST_GOOD_MAX = 120;
const FRESH_MS = 10 * 60_000; // a data-backed card is reused this long instead of being rendered again
const lastGood = new Map<string, { png: ArrayBuffer; at: number }>();
function remember(key: string, png: ArrayBuffer) {
  lastGood.delete(key);
  lastGood.set(key, { png, at: Date.now() });
  if (lastGood.size > LAST_GOOD_MAX) lastGood.delete(lastGood.keys().next().value as string);
}

/**
 * Satori/resvg memory is native and is not handed back: 60 distinct cards took the web container from 0.27 to 1.26 GiB
 * (limit 1.5 GiB) and it stayed there when idle. Past this resident size the server exits once the render queue is empty
 * and the container restarts clean (a few seconds) instead of being OOM-killed at a random moment.
 */
export const RECYCLE_RSS_BYTES = 1024 * 1024 * 1024;
export function shouldRecycle(rss: number, limit = RECYCLE_RSS_BYTES): boolean {
  return rss > limit;
}
let recycling = false;
function recycleIfLarge() {
  if (recycling || process.env.NODE_ENV !== "production" || !shouldRecycle(process.memoryUsage().rss)) return;
  recycling = true;
  void queueTail.finally(() => setTimeout(() => process.exit(0), 1_500));
}

export async function ogResponse(element: ReactNode, { download, complete, key, transient }: OgOptions): Promise<Response> {
  const headers: Record<string, string> = {
    "Cache-Control": complete ? "public, max-age=600, stale-while-revalidate=3600" : "public, max-age=60",
    "X-Content-Type-Options": "nosniff",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="${download.replace(/[^A-Za-z0-9_.-]/g, "_")}.png"`;
  const known = key ? lastGood.get(key) : undefined;
  const kept = known && (!complete || Date.now() - known.at < FRESH_MS) ? known.png : undefined;
  if (kept) return new Response(kept, { headers: { "Content-Type": "image/png", ...headers } });
  // an unfurl bot keeps whatever 200 image it gets: an outage must not leave the branded stand-in on a real player's link
  if (transient) return new Response("temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } });
  const fontData = await loadFonts();
  // Render to bytes inside the queue so the resvg/satori peak happens one card at a time.
  const png = await renderQueue(() => new ImageResponse(element as React.ReactElement, { ...OG_SIZE, fonts: fontData }).arrayBuffer());
  if (complete && key) remember(key, png);
  recycleIfLarge();
  return new Response(png, { headers: { "Content-Type": "image/png", ...headers } });
}

// ponytail: one render at a time per web process (bounds memory in the 768m container); a queue of unfurls waits instead of OOM-killing the server.
let queueTail: Promise<unknown> = Promise.resolve();
function renderQueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queueTail.then(job, job);
  queueTail = run.catch(() => undefined);
  return run;
}

/** The card shown when the subject is unknown, not yet analysed, or the input is invalid. */
export function fallbackCard(locale: OgLocale, title?: string | null) {
  return (
    <Frame title={title ?? "PUBG INSIGHT"} subtitle={tr(locale, "무기·파츠 분석, 맵 착지/사망 분포, 2D 리플레이")}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
        <img src={BRAND_MARK} width={220} height={220} alt="" />
      </div>
    </Frame>
  );
}

export function downloadName(url: URL, name: string): string | null {
  return url.searchParams.get("download") === "1" ? name : null;
}
