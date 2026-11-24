import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, hydrate } from "@tanstack/react-query";
import { productQueryKeys } from "@/api/queryKeys";
import { lookupPlayer, lookupMatch, playerSnapshot, matchSnapshot, publicSnapshot, SNAPSHOT_READS_BUDGET_MS } from "@/seo/server-data";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.7" }) }));
const player = { platform: "steam", player_name: "Tester", account_id: "account.test", state: "ready", discovered_match_count: 0, ready_match_count: 0, partial_match_count: 0 };
const match = { platform: "steam", match_id: "match-one", state: "ready", map_name: "Baltic_Main", participants: [] };
const fetcher = vi.fn();
beforeEach(() => {
  vi.stubEnv("API_INTERNAL_URL", "http://api.test");
  vi.stubGlobal("fetch", fetcher);
  fetcher.mockImplementation(async (request: Request) => {
    const path = new URL(request.url).pathname;
    const data = path === "/api/v1/players/steam/Tester" ? player : path.startsWith("/api/v1/matches/") ? match : path.endsWith("/weapons") ? { state: "ready", pending_match_count: 0, weapons: [] } : { state: "ready", items: [], matches: [], game_modes: [] };
    return Response.json(data);
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); fetcher.mockReset(); });

describe("public server data", () => {
  it("distinguishes definite missing identity from transient upstream failure", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ detail: { code: "PLAYER_NOT_FOUND" } }, { status: 404 }));
    expect((await lookupPlayer("steam", "Missing")).missing).toBe(true);
    fetcher.mockResolvedValueOnce(Response.json({ detail: { code: "UPSTREAM_UNAVAILABLE" } }, { status: 503 }));
    const failed = await lookupPlayer("steam", "Tester");
    expect(failed.missing).toBe(false);
    expect(failed.status).toBe(503);
    fetcher.mockRejectedValueOnce(new Error("network"));
    expect((await lookupPlayer("steam", "Tester")).missing).toBe(false);
  });
  it("rejects an invalid platform before any network work", async () => {
    expect((await lookupPlayer("invalid", "Tester")).missing).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("keeps a pending or empty successful entity valid and forwards trusted client IP", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ ...player, state: "pending" }));
    const result = await lookupPlayer("steam", "Tester");
    expect(result.missing).toBe(false);
    expect(result.data?.state).toBe("pending");
    const request = fetcher.mock.calls[0][0] as Request;
    expect(request.headers.get("x-real-ip")).toBe("203.0.113.7");
    expect(request.url).toBe("http://api.test/api/v1/players/steam/Tester");
  });
  it("hydrates existing public player queries so initial SSR can render real content", async () => {
    const state = await playerSnapshot("steam", "Tester", null);
    const client = new QueryClient();
    hydrate(client, state);
    expect(client.getQueryData(productQueryKeys.player("steam", "Tester"))).toEqual(player);
    expect(client.getQueryData(productQueryKeys.weapons("steam", "Tester"))).toEqual({ state: "ready", pending_match_count: 0, weapons: [] });
    expect(client.getQueryData(productQueryKeys.matches("steam", "Tester"))).toBeTruthy();
    client.clear();
  });
  it("seeds a stale or pending answer as outdated so the browser re-reads it with its grant", async () => {
    fetcher.mockImplementation(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api/v1/players/steam/Tester") return Response.json({ ...player, state: "stale" });
      if (path.endsWith("/weapons")) return Response.json({ state: "partial", pending_match_count: 3, weapons: [] });
      return Response.json({ state: "ready", items: [], matches: [], game_modes: [] });
    });
    const client = new QueryClient();
    hydrate(client, await playerSnapshot("steam", "Tester", null));
    expect(client.getQueryState(productQueryKeys.player("steam", "Tester"))?.dataUpdatedAt).toBe(0);
    expect(client.getQueryState(productQueryKeys.weapons("steam", "Tester"))?.dataUpdatedAt).toBe(0);
    expect(client.getQueryState(productQueryKeys.matches("steam", "Tester"))?.dataUpdatedAt).toBeGreaterThan(0);
    client.clear();
  });
  it("does not hold the page for a section read past the budget", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      fetcher.mockImplementation(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path === "/api/v1/players/steam/SlowOne") return Response.json(player);
        if (path.endsWith("/weapons")) return new Promise<Response>(() => undefined);
        return Response.json({ state: "ready", items: [], matches: [], game_modes: [] });
      });
      const run = playerSnapshot("steam", "SlowOne", null);
      await vi.advanceTimersByTimeAsync(SNAPSHOT_READS_BUDGET_MS + 10);
      const client = new QueryClient();
      hydrate(client, await run);
      expect(client.getQueryData(productQueryKeys.player("steam", "SlowOne"))).toEqual(player);
      expect(client.getQueryData(productQueryKeys.weapons("steam", "SlowOne"))).toBeUndefined();
      expect(client.getQueryData(productQueryKeys.matches("steam", "SlowOne"))).toBeTruthy();
      client.clear();
    } finally {
      vi.useRealTimers();
    }
  });
  it("sends one API call for an unfamiliar missing name, never the parallel reads", async () => {
    fetcher.mockImplementation(async () => Response.json({ detail: { code: "PLAYER_NOT_FOUND" } }, { status: 404 }));
    await playerSnapshot("steam", "NobodyKnowsMe", null);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("starts the reads together with the identity check for a recently resolved player", async () => {
    await playerSnapshot("steam", "Tester", null);
    fetcher.mockClear();
    const first = new Promise<void>((resolve) => fetcher.mockImplementation(async (request: Request) => {
      if (new URL(request.url).pathname === "/api/v1/players/steam/Tester") { await new Promise((r) => setTimeout(r, 20)); resolve(); return Response.json(player); }
      return Response.json({ state: "ready", items: [], matches: [], weapons: [], pending_match_count: 0 });
    }));
    // a second request for the same player is not cached by React cache() outside a request: count calls issued before identity resolves
    const run = playerSnapshot("steam", "Tester", null);
    await first;
    expect(fetcher.mock.calls.length).toBeGreaterThan(1);
    await run;
  });
  it("treats a name from the server-rendered leaderboard as known (reads start with the identity check)", async () => {
    fetcher.mockImplementation(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.startsWith("/api/v1/leaderboards/")) return Response.json({ entries: [{ player_name: "RankOne" }] });
      return Response.json({ state: "ready", items: [], matches: [], weapons: [], pending_match_count: 0 });
    });
    await publicSnapshot("leaderboards", "pc-as");
    fetcher.mockClear();
    let identityAnswered = false;
    let readsBeforeIdentityAnswered = 0;
    fetcher.mockImplementation(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api/v1/players/steam/RankOne") { await new Promise((r) => setTimeout(r, 30)); identityAnswered = true; return Response.json(player); }
      if (!identityAnswered) readsBeforeIdentityAnswered += 1;
      return Response.json({ state: "ready", items: [], matches: [], weapons: [], pending_match_count: 0 });
    });
    await playerSnapshot("steam", "RankOne", null);
    expect(readsBeforeIdentityAnswered).toBeGreaterThan(0);
  });
  it("distinguishes missing matches and hydrates ready matches", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ detail: { code: "MATCH_NOT_FOUND" } }, { status: 404 }));
    expect((await lookupMatch("steam", "absent")).missing).toBe(true);
    const state = await matchSnapshot("steam", "Tester", "match-one");
    const client = new QueryClient(); hydrate(client, state);
    expect(client.getQueryData(productQueryKeys.matchDetail("steam", "match-one"))).toEqual(match);
    client.clear();
  });
  it("does not turn successful empty public collections into absence", async () => {
    const state = await publicSnapshot("notices");
    const client = new QueryClient(); hydrate(client, state);
    expect(client.getQueryData(["notices", "public"])).toEqual({ state: "ready", items: [], matches: [], game_modes: [] });
    client.clear();
  });
});
