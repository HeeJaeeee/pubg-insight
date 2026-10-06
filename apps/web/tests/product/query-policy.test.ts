import { describe, expect, it, vi } from "vitest";

describe("Product Query Policy and Keys", () => {
  it("exports stable hierarchical query keys from @/api/queryKeys", async () => {
    const { productQueryKeys } = await import("@/api/queryKeys");

    expect(productQueryKeys.all).toEqual(["product"]);
    expect(productQueryKeys.players()).toEqual(["product", "players"]);
    expect(productQueryKeys.player("steam", "WiskyNINJA")).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
    ]);
    expect(productQueryKeys.matches("steam", "WiskyNINJA")).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
      "matches",
    ]);
    expect(productQueryKeys.matchDetail("steam", "match-01")).toEqual([
      "product",
      "matches",
      "steam",
      "match-01",
    ]);
    expect(productQueryKeys.weapons("steam", "WiskyNINJA")).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
      "weapons",
    ]);
    expect(
      productQueryKeys.attachments("steam", "WiskyNINJA", "Item_Weapon_M416_C")
    ).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
      "weapons",
      "Item_Weapon_M416_C",
      "attachments",
    ]);
  });

  it("enforces exact bounded refetch policy for serving states", async () => {
    const { getServingRefetchInterval } = await import("@/api/product");

    // Exact policy from specification:
    // pending -> 1500 ms
    // partial -> 3000 ms
    // ready -> false (stopped)
    // stale -> false (stopped)
    expect(getServingRefetchInterval("pending")).toBe(1500);
    expect(getServingRefetchInterval("partial")).toBe(3000);
    expect(getServingRefetchInterval("ready")).toBe(false);
    expect(getServingRefetchInterval("stale")).toBe(false);
    expect(getServingRefetchInterval(undefined)).toBe(false);
    expect(getServingRefetchInterval(null)).toBe(false);
  });

  it("configures every public product query for five-minute freshness without focus/reconnect refetch", async () => {
    const {
      PUBLIC_PRODUCT_STALE_TIME_MS,
      PUBLIC_PRODUCT_GC_TIME_MS,
      playerQueryOptions,
      recentMatchesQueryOptions,
      seasonSummaryQueryOptions,
      rankedSummaryQueryOptions,
      lifetimeSummaryQueryOptions,
      matchDetailQueryOptions,
      weaponAnalyticsQueryOptions,
      attachmentAnalyticsQueryOptions,
    } = await import("@/api/product");

    expect(PUBLIC_PRODUCT_STALE_TIME_MS).toBe(5 * 60 * 1000);
    expect(PUBLIC_PRODUCT_GC_TIME_MS).toBe(24 * 60 * 60 * 1000);

    const options = [
      playerQueryOptions("steam", "WiskyNINJA"),
      recentMatchesQueryOptions("steam", "WiskyNINJA"),
      seasonSummaryQueryOptions("steam", "WiskyNINJA", "current"),
      rankedSummaryQueryOptions("steam", "WiskyNINJA", "current"),
      lifetimeSummaryQueryOptions("steam", "WiskyNINJA"),
      matchDetailQueryOptions("steam", "match-01"),
      weaponAnalyticsQueryOptions("steam", "WiskyNINJA"),
      attachmentAnalyticsQueryOptions(
        "steam",
        "WiskyNINJA",
        "Item_Weapon_M416_C"
      ),
    ];

    for (const option of options) {
      expect(option.staleTime).toBe(PUBLIC_PRODUCT_STALE_TIME_MS);
      expect(option.gcTime).toBe(PUBLIC_PRODUCT_GC_TIME_MS);
      expect(option.refetchOnWindowFocus).toBe(false);
      expect(option.refetchOnReconnect).toBe(false);
      expect(option.retry).toBe(false);
    }
  });

  it("configures query options with retry: false and state-driven refetchInterval", async () => {
    const {
      playerQueryOptions,
      recentMatchesQueryOptions,
      matchDetailQueryOptions,
      weaponAnalyticsQueryOptions,
      attachmentAnalyticsQueryOptions,
    } = await import("@/api/product");

    const playerOpt = playerQueryOptions("steam", "WiskyNINJA");
    expect(playerOpt.queryKey).toEqual(["product", "players", "steam", "WiskyNINJA"]);
    expect(playerOpt.retry).toBe(false);

    const matchesOpt = recentMatchesQueryOptions("steam", "WiskyNINJA");
    expect(matchesOpt.queryKey).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
      "matches",
    ]);
    expect(matchesOpt.retry).toBe(false);

    const matchOpt = matchDetailQueryOptions("steam", "match-01");
    expect(matchOpt.queryKey).toEqual(["product", "matches", "steam", "match-01"]);
    expect(matchOpt.retry).toBe(false);

    const weaponsOpt = weaponAnalyticsQueryOptions("steam", "WiskyNINJA");
    expect(weaponsOpt.queryKey).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
      "weapons",
    ]);
    expect(weaponsOpt.retry).toBe(false);

    const attachOpt = attachmentAnalyticsQueryOptions(
      "steam",
      "WiskyNINJA",
      "Item_Weapon_M416_C"
    );
    expect(attachOpt.queryKey).toEqual([
      "product",
      "players",
      "steam",
      "WiskyNINJA",
      "weapons",
      "Item_Weapon_M416_C",
      "attachments",
    ]);
    expect(attachOpt.retry).toBe(false);
  });

  it("stops polling a final partial state and bounds every poll loop", async () => {
    const { getServingPollInterval, analyticsInFlight, recentMatchesInFlight, SERVING_MAX_POLLS } = await import("@/api/product");

    expect(getServingPollInterval("pending", false, 0)).toBe(1500);
    expect(getServingPollInterval("partial", true, 0)).toBe(3000);
    // partial with nothing in flight = telemetry issues, final: no polling
    expect(getServingPollInterval("partial", false, 0)).toBe(false);
    expect(getServingPollInterval("ready", true, 0)).toBe(false);
    expect(getServingPollInterval("pending", true, SERVING_MAX_POLLS)).toBe(false);

    expect(analyticsInFlight({ pending_match_count: 0 })).toBe(false);
    expect(analyticsInFlight({ pending_match_count: 2 })).toBe(true);
    expect(analyticsInFlight({})).toBe(true);
    expect(
      recentMatchesInFlight({ unresolved_match_count: 0, matches: [{ state: "partial" }, { state: "ready" }] } as never),
    ).toBe(false);
    expect(recentMatchesInFlight({ unresolved_match_count: 0, matches: [{ state: "pending" }] } as never)).toBe(true);
    expect(recentMatchesInFlight({ unresolved_match_count: 3, matches: [] } as never)).toBe(true);
  });

  it("retries a rate-limited GET with Retry-After instead of failing the section", async () => {
    vi.useFakeTimers();
    try {
      const { requestWithBackoff, backoffDelayMs } = await import("@/api/product");
      expect(backoffDelayMs(0, "2")).toBe(2000);
      expect(backoffDelayMs(2, null)).toBe(3200);
      expect(backoffDelayMs(0, "999")).toBe(15_000);

      const limited = { error: { code: "RATE_LIMITED" }, response: new Response(null, { status: 429, headers: { "Retry-After": "1" } }) };
      const call = vi
        .fn()
        .mockResolvedValueOnce(limited)
        .mockResolvedValueOnce({ data: { ok: true }, response: new Response(null, { status: 200 }) });
      const pending = requestWithBackoff(call, "x");
      await vi.advanceTimersByTimeAsync(1500);
      await expect(pending).resolves.toEqual({ ok: true });
      expect(call).toHaveBeenCalledTimes(2);

      // a real error (404) is not retried
      const notFound = vi.fn().mockResolvedValue({ error: { code: "PLAYER_NOT_FOUND" }, response: new Response(null, { status: 404 }) });
      await expect(requestWithBackoff(notFound, "x")).rejects.toEqual({ code: "PLAYER_NOT_FOUND" });
      expect(notFound).toHaveBeenCalledTimes(1);

      // bounded: gives up after the retry budget
      const always = vi.fn().mockResolvedValue(limited);
      const giveUp = requestWithBackoff(always, "x");
      const settled = expect(giveUp).rejects.toEqual({ code: "RATE_LIMITED" });
      await vi.advanceTimersByTimeAsync(10_000);
      await settled;
      expect(always).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });
});
