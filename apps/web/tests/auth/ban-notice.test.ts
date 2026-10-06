import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth/config", () => ({ readAuthConfig: () => ({ secret: "test-secret-0123456789abcdef0123456789" }) }));

const { assertNotBanned, banNotice, BAN_NOTICE_TTL_MS, decodeBanNotice, encodeBanNotice } = await import("../../src/auth/ban-notice");
const { POST } = await import("../../src/app/api/account/ban-notice/route");
const { banNoticeRows } = await import("../../src/v2/scenes/auth/BannedNotice");

const SECRET = "test-secret-0123456789abcdef0123456789";
const NOW = Date.parse("2026-09-27T05:00:00.000Z");

function thrown(fn: () => void): { status?: string; body?: { code?: string; message?: string } } {
  try {
    fn();
  } catch (error) {
    return error as { status?: string; body?: { code?: string; message?: string } };
  }
  throw new Error("expected a throw");
}

describe("signed ban notice (round 17)", () => {
  it("round-trips the reason and end date", () => {
    const token = encodeBanNotice({ reason: "욕설 및 비매너", expiresAt: "2026-10-01T00:00:00.000Z" }, SECRET, NOW);
    expect(decodeBanNotice(token, SECRET, NOW + 1000)).toEqual({ reason: "욕설 및 비매너", expiresAt: "2026-10-01T00:00:00.000Z" });
  });

  it("rejects tampered, foreign-secret, stale and malformed notices", () => {
    const token = encodeBanNotice({ reason: "사유", expiresAt: null }, SECRET, NOW);
    const [prefix, , sig] = token.split(".");
    const forged = `${prefix}.${Buffer.from(JSON.stringify({ reason: "가짜 안내", expiresAt: null, iat: NOW })).toString("base64url")}.${sig}`;
    expect(decodeBanNotice(forged, SECRET, NOW)).toBeNull();
    expect(decodeBanNotice(token, "other-secret", NOW)).toBeNull();
    expect(decodeBanNotice(token, SECRET, NOW + BAN_NOTICE_TTL_MS + 1)).toBeNull();
    expect(decodeBanNotice("You have been banned from this application.", SECRET, NOW)).toBeNull();
    expect(decodeBanNotice(undefined, SECRET, NOW)).toBeNull();
    expect(decodeBanNotice(`${token}.x`, SECRET, NOW)).toBeNull();
  });

  it("maps Better Auth's placeholder reason to none", () => {
    const token = encodeBanNotice({ reason: "No reason", expiresAt: null }, SECRET, NOW);
    expect(decodeBanNotice(token, SECRET, NOW)).toEqual({ reason: null, expiresAt: null });
  });

  it("refuses an active ban with BANNED_USER and a signed notice", () => {
    const e = thrown(() => assertNotBanned({ banned: true, banReason: "도배", banExpires: new Date("2026-10-01T00:00:00Z") }, SECRET, NOW));
    expect(e.body?.code).toBe("BANNED_USER");
    expect(decodeBanNotice(e.body?.message, SECRET, NOW)).toEqual({ reason: "도배", expiresAt: "2026-10-01T00:00:00.000Z" });
    const permanent = thrown(() => assertNotBanned({ banned: true, banReason: null, banExpires: null }, SECRET, NOW));
    expect(decodeBanNotice(permanent.body?.message, SECRET, NOW)).toEqual({ reason: null, expiresAt: null });
  });

  it("lets unbanned users and expired bans through (the admin plugin lifts expired bans)", () => {
    expect(() => assertNotBanned(null, SECRET, NOW)).not.toThrow();
    expect(() => assertNotBanned({ banned: false }, SECRET, NOW)).not.toThrow();
    expect(() => assertNotBanned({ banned: true, banExpires: new Date(NOW - 1000) }, SECRET, NOW)).not.toThrow();
  });

  it("hooks session creation and is registered ahead of the admin plugin", async () => {
    const plugin = banNotice(SECRET);
    const init = plugin.init!({} as never) as { options: { databaseHooks: { session: { create: { before: (s: unknown, ctx: unknown) => Promise<unknown> } } } } };
    const findUserById = vi.fn().mockResolvedValue({ banned: true, banReason: "x", banExpires: null });
    await expect(init.options.databaseHooks.session.create.before({ userId: "u1" }, { context: { internalAdapter: { findUserById } } })).rejects.toMatchObject({
      body: { code: "BANNED_USER" },
    });
    const fs = await import("node:fs");
    const source = fs.readFileSync(new URL("../../src/auth/server.ts", import.meta.url), "utf8");
    expect(source.indexOf("banNotice(config.secret)")).toBeGreaterThan(-1);
    expect(source.indexOf("banNotice(config.secret)")).toBeLessThan(source.indexOf("admin(buildAdminPluginOptions"));
  });
});

describe("POST /api/account/ban-notice", () => {
  const req = (body: unknown) =>
    new Request("https://pubginsight.com/api/account/ban-notice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  it("returns the verified reason / end date", async () => {
    const token = encodeBanNotice({ reason: "도배", expiresAt: "2026-10-01T00:00:00.000Z" }, SECRET);
    const res = await POST(req({ token }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ reason: "도배", expiresAt: "2026-10-01T00:00:00.000Z" });
  });

  it("refuses crafted notices", async () => {
    expect((await POST(req({ token: "BAN1.e30.bad" }))).status).toBe(400);
    expect((await POST(req({}))).status).toBe(400);
  });
});

describe("banNoticeRows", () => {
  it("formats the end date in Korea time with the time left", () => {
    const rows = banNoticeRows({ reason: "도배", expiresAt: "2026-10-01T00:00:00.000Z" }, NOW);
    expect(rows.reason).toBe("도배");
    expect(rows.until).toContain("2026년 10월 1일");
    expect(rows.until).toContain("3일 남음");
    expect(banNoticeRows({ reason: null, expiresAt: null }, NOW)).toEqual({ reason: "안내된 사유가 없습니다", until: "기한 없음 (영구 정지)" });
  });
});
