import { createHmac, timingSafeEqual } from "node:crypto";

import type { BetterAuthPlugin } from "better-auth";
import { APIError } from "better-auth/api";

/**
 * Banned sign-in notice (round 17).
 *
 * Better Auth's admin plugin refuses a banned member's new session with a fixed English message,
 * which the OAuth callback forwards as `?error=BANNED_USER&error_description=...` and email
 * sign-in returns as `{ code: "BANNED_USER", message }`. The login page could only show a generic
 * failure. This plugin runs first (it is listed before `admin`) and refuses the session with the
 * same code, but its message is a signed notice carrying the ban reason and end date. The login
 * page sends the notice back to `/api/account/ban-notice`, which verifies the signature before
 * anything is shown — a crafted link cannot put arbitrary text on the login page.
 *
 * Expired bans are left to the admin plugin (it lifts them and lets the sign-in continue).
 */

export const BAN_NOTICE_PREFIX = "BAN1";
/** A notice is only honoured shortly after the refused sign-in. */
export const BAN_NOTICE_TTL_MS = 60 * 60 * 1000;
const MAX_REASON_LENGTH = 300;
/** Better Auth's placeholder when an administrator gave no reason. */
const NO_REASON = "No reason";

export interface BanNotice {
  reason: string | null;
  /** ISO timestamp; null = no end date. */
  expiresAt: string | null;
}

interface BanNoticePayload extends BanNotice {
  iat: number;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(`ban-notice:${payload}`).digest("base64url");

export function normalizeBanReason(reason: unknown): string | null {
  if (typeof reason !== "string") return null;
  const trimmed = reason.trim();
  if (!trimmed || trimmed === NO_REASON) return null;
  return trimmed.slice(0, MAX_REASON_LENGTH);
}

export function encodeBanNotice(notice: BanNotice, secret: string, now: number = Date.now()): string {
  const payload: BanNoticePayload = { reason: normalizeBanReason(notice.reason), expiresAt: notice.expiresAt, iat: now };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${BAN_NOTICE_PREFIX}.${body}.${sign(body, secret)}`;
}

/** Verified notice, or null when the token is malformed, tampered with, or stale. */
export function decodeBanNotice(token: unknown, secret: string, now: number = Date.now()): BanNotice | null {
  if (typeof token !== "string" || token.length > 2048) return null;
  const [prefix, body, signature, extra] = token.split(".");
  if (prefix !== BAN_NOTICE_PREFIX || !body || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  let payload: Partial<BanNoticePayload>;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<BanNoticePayload>;
  } catch {
    return null;
  }
  if (typeof payload.iat !== "number" || now - payload.iat > BAN_NOTICE_TTL_MS || payload.iat - now > 60_000) return null;
  const expiresAt = typeof payload.expiresAt === "string" && !Number.isNaN(Date.parse(payload.expiresAt)) ? payload.expiresAt : null;
  return { reason: normalizeBanReason(payload.reason), expiresAt };
}

interface BannableUser {
  banned?: boolean | null;
  banReason?: string | null;
  banExpires?: Date | string | null;
}

/** The hook body, separated for tests. Throws BANNED_USER with a signed notice for an active ban. */
export function assertNotBanned(user: BannableUser | null | undefined, secret: string, now: number = Date.now()): void {
  if (!user?.banned) return;
  const expires = user.banExpires ? new Date(user.banExpires) : null;
  if (expires && expires.getTime() < now) return; // the admin plugin lifts an expired ban
  throw APIError.from("FORBIDDEN", {
    message: encodeBanNotice({ reason: user.banReason ?? null, expiresAt: expires ? expires.toISOString() : null }, secret, now),
    code: "BANNED_USER",
  });
}

export function banNotice(secret: string): BetterAuthPlugin {
  return {
    id: "ban-notice",
    init() {
      return {
        options: {
          databaseHooks: {
            session: {
              create: {
                async before(session, ctx) {
                  if (!ctx) return;
                  const user = (await ctx.context.internalAdapter.findUserById(session.userId)) as BannableUser | null;
                  assertNotBanned(user, secret);
                },
              },
            },
          },
        },
      };
    },
  };
}
