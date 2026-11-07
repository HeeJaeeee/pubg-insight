import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isMaintenanceAdmin, resetAdminVerdicts } from "@/maintenance/admin";
import { parseMaintenance, readMaintenance, resetMaintenanceCache } from "@/maintenance/flag";
import { kstTime, localeFor, renderMaintenanceHtml, retryAfterSeconds } from "@/maintenance/render";

const redis = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/auth/redis", () => ({ getAuthRedis: () => redis }));

const fixture = JSON.parse(readFileSync(resolve(__dirname, "../../../../tests/fixtures/maintenance_flag.json"), "utf-8")) as Array<{
  name: string; raw: string | null; enabled: boolean; message?: string; until?: string | null;
}>;

beforeEach(() => {
  resetMaintenanceCache();
  resetAdminVerdicts();
  redis.get.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("flag parser shared with the API", () => {
  it.each(fixture)("$name", (c) => {
    const state = parseMaintenance(c.raw);
    expect(state !== null).toBe(c.enabled);
    if (state) expect(state).toEqual({ message: c.message, until: c.until });
  });
});

describe("readMaintenance", () => {
  it("reads the key and caches for a moment", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ enabled: true, message: "work" }));
    expect(await readMaintenance(1_000)).toEqual({ message: "work", until: null });
    redis.get.mockResolvedValue(null);
    expect((await readMaintenance(1_500))?.message).toBe("work");
    expect(await readMaintenance(4_000)).toBeNull();
  });
  it("fails open when Redis throws or hangs", async () => {
    redis.get.mockRejectedValue(new Error("down"));
    expect(await readMaintenance()).toBeNull();
    resetMaintenanceCache();
    vi.useFakeTimers();
    redis.get.mockReturnValue(new Promise(() => undefined));
    const pending = readMaintenance();
    await vi.advanceTimersByTimeAsync(600);
    expect(await pending).toBeNull();
  });
});

describe("maintenance screen", () => {
  const state = { message: "DB <maintenance> & \"work\"", until: "2026-11-08T02:30:00Z" };
  it("is the site's look as one document: static styles, insignia wordmark, escaped message, end plate in KST", () => {
    const html = renderMaintenanceHtml("ko", state);
    expect(html).toContain('lang="ko"');
    expect(html).toContain("/fonts/maintenance/maintenance.css");
    expect(html).toContain("/fonts/maintenance/pretendard.css");
    expect(html).toContain("PUBG</span> INSIGHT");
    expect(html).toContain("점검 중입니다");
    expect(html).toContain("DB &lt;maintenance&gt; &amp; &quot;work&quot;");
    expect(html).toContain('data-until="2026-11-08T02:30:00Z"');
    expect(html).toContain("11:30 KST 종료 예정");
    expect(html).toContain("예상 종료까지");
    expect(html).toContain("noindex");
  });
  it("lets the stylesheets win over the plain fallback style (the fallback comes first)", () => {
    const html = renderMaintenanceHtml("ko", state);
    expect(html.indexOf("<style>")).toBeGreaterThan(-1);
    expect(html.indexOf("<style>")).toBeLessThan(html.indexOf("/fonts/maintenance/maintenance.css"));
    expect(html.indexOf("<style>")).toBeLessThan(html.indexOf("/fonts/maintenance/pretendard.css"));
  });
  it("counts down and reloads by itself when the API says the service is back", () => {
    const html = renderMaintenanceHtml("ko", state);
    expect(html).toContain('src="/fonts/maintenance/maintenance.js"');
    expect(html).toContain('data-u-m="분"');
    expect(html).toContain('data-soon="곧 다시 열립니다"');
    const script = readFileSync(resolve(__dirname, "../../public/fonts/maintenance/maintenance.js"), "utf-8");
    expect(script).toContain("/api/v1/maintenance");
    expect(script).toContain("location.reload()");
  });
  it("has an English form and a default sentence, and no end plate when none is set", () => {
    const html = renderMaintenanceHtml("en", { message: "", until: null });
    expect(html).toContain("Under maintenance");
    expect(html).toContain("maintenance to keep the service stable");
    expect(html).not.toContain("<time");
    expect(html).not.toContain('id="eta"');
  });
  it("chooses the language from the path, then Accept-Language", () => {
    expect(localeFor("/en/players/steam/x", null)).toBe("en");
    expect(localeFor("/players/steam/x", "en-US,en;q=0.9")).toBe("en");
    expect(localeFor("/players/steam/x", "ko-KR")).toBe("ko");
    expect(localeFor("/ko", "en-US")).toBe("ko");
  });
  it("derives Retry-After from the end time within bounds", () => {
    const now = Date.parse("2026-11-08T02:00:00Z");
    expect(retryAfterSeconds(null, now)).toBe(300);
    expect(retryAfterSeconds("2026-11-08T02:10:00Z", now)).toBe(600);
    expect(retryAfterSeconds("2026-11-08T09:00:00Z", now)).toBe(1800);
    expect(retryAfterSeconds("2026-11-08T01:00:00Z", now)).toBe(30);
    expect(kstTime("nope")).toBeNull();
  });
});

describe("administrator check", () => {
  const session = (body: unknown, ok = true) => vi.fn(async (_url?: string, _init?: unknown) => new Response(JSON.stringify(body), { status: ok ? 200 : 401 }));
  it("needs a session cookie before asking anything", async () => {
    const fetcher = session({ user: { role: "admin", twoFactorEnabled: true } });
    expect(await isMaintenanceAdmin(null, fetcher as unknown as typeof fetch)).toBe(false);
    expect(await isMaintenanceAdmin("theme=dark", fetcher as unknown as typeof fetch)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("accepts only role admin with two-factor, and caches the verdict briefly", async () => {
    const admin = session({ user: { role: "admin", twoFactorEnabled: true } });
    expect(await isMaintenanceAdmin("better-auth.session_token=a", admin as unknown as typeof fetch, 1_000)).toBe(true);
    expect(await isMaintenanceAdmin("better-auth.session_token=a", admin as unknown as typeof fetch, 2_000)).toBe(true);
    expect(admin).toHaveBeenCalledTimes(1);
    for (const body of [{ user: { role: "admin", twoFactorEnabled: false } }, { user: { role: "user", twoFactorEnabled: true } }, null, {}]) {
      resetAdminVerdicts();
      expect(await isMaintenanceAdmin("better-auth.session_token=b", session(body) as unknown as typeof fetch)).toBe(false);
    }
  });
  it("forwards the client address and agent to the session call", async () => {
    const fetcher = session({ user: { role: "admin", twoFactorEnabled: true } });
    await isMaintenanceAdmin("a_session_token=1", fetcher as unknown as typeof fetch, 1_000, { "x-real-ip": "203.0.113.9", "user-agent": "UA" });
    const init = fetcher.mock.calls[0][1] as unknown as { headers: Record<string, string> };
    expect(init.headers).toMatchObject({ "x-real-ip": "203.0.113.9", "user-agent": "UA", cookie: "a_session_token=1" });
  });
  it("fails closed for that request when the session call fails", async () => {
    expect(await isMaintenanceAdmin("a_session_token=1", session(null, false) as unknown as typeof fetch)).toBe(false);
    resetAdminVerdicts();
    expect(await isMaintenanceAdmin("a_session_token=1", (async () => { throw new Error("boom"); }) as unknown as typeof fetch)).toBe(false);
  });
});
