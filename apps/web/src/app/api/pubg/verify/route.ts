import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { getAuthRedis } from "@/auth/redis";
import { resolveClientIp } from "@/auth/request-policy";
import { verifyTurnstileToken } from "@/auth/turnstile";
import { maintenanceRefusal } from "@/maintenance/guard";

export const runtime = "nodejs";
const TTL = 600;
const SCOPES = /^\/api\/v1\/(?:players\/(?:steam|kakao|psn|xbox)\/[^/?#]{1,40}|matches\/(?:steam|kakao|psn|xbox)\/[^/?#]{1,100}|leaderboards\/[^/?#]{1,20}\/[^/?#]{1,20})$/;
const COUNT = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],600) end; return n";
const reply = (status: number, code: string) => Response.json({ detail: { code } }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request): Promise<Response> {
  const refused = await maintenanceRefusal(request);
  if (refused) return refused;
  const environment = (process.env.APP_ENV || "local") as "local" | "parity" | "production";
  const origin = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000").origin;
  if (request.headers.get("origin") !== origin) return reply(403, "UNTRUSTED_ORIGIN");
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply(400, "INVALID_REQUEST");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) { await reader.cancel(); return reply(413, "REQUEST_TOO_LARGE"); }
      chunks.push(value);
    }
    let body: { token?: unknown; scope?: unknown };
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { return reply(400, "INVALID_REQUEST"); }
    if (!body || typeof body.scope !== "string" || !SCOPES.test(body.scope)
      || typeof body.token !== "string" || !body.token || body.token.length > 2048) return reply(400, "INVALID_REQUEST");
    const ip = resolveClientIp(request.headers, environment);
    if (!isIP(ip)) return reply(403, "INVALID_CLIENT_IP");
    const secretKey = process.env.PUBG_ACQUISITION_TURNSTILE_SECRET_KEY?.trim();
    if (environment === "production" && !secretKey) return reply(503, "VERIFICATION_UNAVAILABLE");
    const redis = getAuthRedis();
    const count = Number(await redis.eval(COUNT, 1, `abuse:pubg:verify:${createHash("sha256").update(ip).digest("hex")}`));
    if (!Number.isFinite(count) || count > 10) return reply(429, "VERIFICATION_RATE_LIMITED");
    const checked = await verifyTurnstileToken({ token: body.token, remoteIp: ip, environment, secretKey,
      expectedAction: "pubg-acquire", expectedHostname: new URL(origin).hostname });
    if (!checked.success) return reply(403, "HUMAN_VERIFICATION_FAILED");
    const grant = randomBytes(32).toString("hex");
    const expires = Math.floor(Date.now() / 1000) + TTL;
    await redis.set(`abuse:pubg:grant:${createHash("sha256").update(grant).digest("hex")}`,
      JSON.stringify({ ip, scope: body.scope, expires }), "EX", TTL);
    return Response.json({ grant, expires }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return reply(503, "VERIFICATION_UNAVAILABLE");
  }
}
