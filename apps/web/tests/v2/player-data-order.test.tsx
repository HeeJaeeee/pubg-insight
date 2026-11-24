// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const calls: string[] = [];
let answerPlayer: (value: unknown) => void = () => undefined;
let nextPlayer: unknown = null;
const summary = { platform: "steam", player_name: "Fresh", account_id: "a", state: "pending", discovered_match_count: 1, ready_match_count: 0, partial_match_count: 0, updated_at: "2026-11-24T00:00:00Z" };

vi.mock("@/api/client", () => ({
  apiClient: {
    GET: (path: string) => {
      calls.push(path);
      if (path === "/api/v1/players/{platform}/{player_name}") {
        if (nextPlayer) return Promise.resolve({ data: nextPlayer, response: new Response(null, { status: 200 }) });
        return new Promise((resolve) => { answerPlayer = (data) => resolve({ data, response: new Response(null, { status: 200 }) }); });
      }
      return Promise.resolve({ data: { state: "pending", pending_match_count: 1, weapons: [], matches: [] }, response: new Response(null, { status: 200 }) });
    },
  },
}));

import { usePlayerData } from "@/v2/data/usePlayerData";

describe("player page data order", () => {
  it("reads no player section before the summary has answered (a first search would 404 them)", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => usePlayerData("steam", "Fresh", null), { wrapper });
    await waitFor(() => expect(calls).toContain("/api/v1/players/{platform}/{player_name}"));
    expect(calls).toEqual(["/api/v1/players/{platform}/{player_name}"]);
    await act(async () => answerPlayer(summary));
    await waitFor(() => expect(calls).toContain("/api/v1/players/{platform}/{player_name}/weapons"));
    expect(result.current.player.data?.player_name).toBe("Fresh");
    client.clear();
  });

  it("re-reads the sections with the grant after a stale answer, and again once updated_at moves", async () => {
    calls.length = 0;
    nextPlayer = { ...summary, player_name: "Old", state: "stale", ready_match_count: 1 };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const ranked = () => calls.filter((c) => c.endsWith("/ranked")).length;
    const weapons = () => calls.filter((c) => c.endsWith("/weapons")).length;
    const { result } = renderHook(() => usePlayerData("steam", "Old", null), { wrapper });
    await waitFor(() => expect(result.current.player.data?.state).toBe("stale"));
    await waitFor(() => expect(ranked()).toBeGreaterThan(0));
    const before = weapons();
    nextPlayer = { ...summary, player_name: "Old", state: "ready", ready_match_count: 1, updated_at: "2026-11-24T00:05:00Z" };
    await act(async () => { await result.current.player.refetch(); });
    await waitFor(() => expect(weapons()).toBeGreaterThan(before));
    client.clear();
    nextPlayer = null;
  });
});
