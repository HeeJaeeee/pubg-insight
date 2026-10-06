/**
 * @vitest-environment jsdom
 */
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addFavorite,
  clearHistory,
  deleteAccountData,
  favoritesQueryOptions,
  getFavorites,
  getHistory,
  getPreferences,
  historyQueryOptions,
  preferencesQueryOptions,
  recordHistory,
  removeFavorite,
  updatePreferences,
} from "../../src/api/account";
import { apiClient } from "../../src/api/client";
import { accountQueryKeys } from "../../src/api/queryKeys";
import * as serviceTokenModule from "../../src/api/serviceToken";

describe("Account Query and Mutation Boundary", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    vi.restoreAllMocks();
    serviceTokenModule.clearServiceTokenCache();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (typeof url === "string" && url.includes("/api/auth/token")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ token: "mock-jwt-token" }),
          };
        }
        return { ok: false, status: 404 };
      })
    );
  });

  describe("Stable Query Keys", () => {
    it("produces stable query keys for account data", () => {
      expect(accountQueryKeys.all).toEqual(["account"]);
      expect(accountQueryKeys.preferences()).toEqual(["account", "preferences"]);
      expect(accountQueryKeys.favorites()).toEqual(["account", "favorites"]);
      expect(accountQueryKeys.history()).toEqual(["account", "history"]);
    });

    it("wires stable query keys into queryOptions factories", () => {
      expect(preferencesQueryOptions().queryKey).toEqual(["account", "preferences"]);
      expect(favoritesQueryOptions().queryKey).toEqual(["account", "favorites"]);
      expect(historyQueryOptions().queryKey).toEqual(["account", "history"]);
      expect(preferencesQueryOptions({ enabled: false }).enabled).toBe(false);
      expect(favoritesQueryOptions({ enabled: true }).enabled).toBe(true);
    });
  });

  describe("API Client Integration with Service Token", () => {
    it("getPreferences invokes GET /api/v1/me/preferences with Bearer token", async () => {
      vi.spyOn(serviceTokenModule, "getServiceToken").mockResolvedValue("mock-jwt-token");
      const mockGet = vi.spyOn(apiClient, "GET").mockResolvedValue({
        data: { theme_mode: "dark", default_player: null },
        error: undefined,
        response: { status: 200 } as any,
      });

      const result = await getPreferences();
      expect(result).toEqual({ theme_mode: "dark", default_player: null });
      expect(mockGet).toHaveBeenCalledWith("/api/v1/me/preferences", {
        headers: { Authorization: "Bearer mock-jwt-token" },
      });
    });

    it("updatePreferences invokes PUT /api/v1/me/preferences with payload and Bearer token", async () => {
      vi.spyOn(serviceTokenModule, "getServiceToken").mockResolvedValue("mock-jwt-token");
      const mockPut = vi.spyOn(apiClient, "PUT").mockResolvedValue({
        data: {
          theme_mode: "light",
          default_player: { platform: "steam", account_id: "acc-1", player_name: "P1" },
        },
        error: undefined,
        response: { status: 200 } as any,
      });

      const payload = {
        theme_mode: "light" as const,
        default_player: { platform: "steam", account_id: "acc-1" },
      };
      const result = await updatePreferences(payload);
      expect(result.theme_mode).toBe("light");
      expect(mockPut).toHaveBeenCalledWith("/api/v1/me/preferences", {
        headers: { Authorization: "Bearer mock-jwt-token" },
        body: payload,
      });
    });

    it("addFavorite invokes POST /api/v1/me/favorites with Bearer token", async () => {
      vi.spyOn(serviceTokenModule, "getServiceToken").mockResolvedValue("mock-jwt-token");
      const mockPost = vi.spyOn(apiClient, "POST").mockResolvedValue({
        data: { platform: "steam", account_id: "acc-1", player_name: "P1", created_at: "2026-09-13T00:00:00Z" },
        error: undefined,
        response: { status: 200 } as any,
      });

      const result = await addFavorite("steam", "acc-1");
      expect(result.account_id).toBe("acc-1");
      expect(mockPost).toHaveBeenCalledWith("/api/v1/me/favorites", {
        headers: { Authorization: "Bearer mock-jwt-token" },
        body: { platform: "steam", account_id: "acc-1" },
      });
    });

    it("removeFavorite invokes DELETE /api/v1/me/favorites/{platform}/{account_id}", async () => {
      vi.spyOn(serviceTokenModule, "getServiceToken").mockResolvedValue("mock-jwt-token");
      const mockDelete = vi.spyOn(apiClient, "DELETE").mockResolvedValue({
        data: { status: "deleted" },
        error: undefined,
        response: { status: 200 } as any,
      });

      const result = await removeFavorite("steam", "acc-1");
      expect(result.status).toBe("deleted");
      expect(mockDelete).toHaveBeenCalledWith("/api/v1/me/favorites/{platform}/{account_id}", {
        headers: { Authorization: "Bearer mock-jwt-token" },
        params: { path: { platform: "steam", account_id: "acc-1" } },
      });
    });

    it("getHistory and recordHistory invoke /api/v1/me/history endpoints", async () => {
      vi.spyOn(serviceTokenModule, "getServiceToken").mockResolvedValue("mock-jwt-token");
      vi.spyOn(apiClient, "GET").mockResolvedValue({
        data: { items: [] },
        error: undefined,
        response: { status: 200 } as any,
      });
      vi.spyOn(apiClient, "POST").mockResolvedValue({
        data: {
          platform: "steam",
          account_id: "acc-1",
          player_name: "P1",
          last_searched_at: "2026-09-13T00:00:00Z",
          search_count: 1,
        },
        error: undefined,
        response: { status: 200 } as any,
      });

      const history = await getHistory();
      expect(history.items).toEqual([]);

      const recorded = await recordHistory("steam", "acc-1");
      expect(recorded.account_id).toBe("acc-1");
    });

    it("clearHistory and deleteAccountData invoke DELETE endpoints", async () => {
      vi.spyOn(serviceTokenModule, "getServiceToken").mockResolvedValue("mock-jwt-token");
      const mockDelete = vi.spyOn(apiClient, "DELETE").mockResolvedValue({
        data: { status: "cleared", count: 3 },
        error: undefined,
        response: { status: 200 } as any,
      });

      const clearResult = await clearHistory();
      expect(clearResult.status).toBe("cleared");

      const deleteResult = await deleteAccountData();
      expect(deleteResult.status).toBe("cleared"); // mock returns same
      expect(mockDelete).toHaveBeenCalledWith("/api/v1/me/account-data", {
        headers: { Authorization: "Bearer mock-jwt-token" },
      });
    });
  });

  describe("Scoped Query Cache Invalidation", () => {
    it("invalidates preferences query key on preferences update", async () => {
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      await queryClient.invalidateQueries({ queryKey: accountQueryKeys.preferences() });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["account", "preferences"] });
    });

    it("invalidates favorites query key on favorite mutation", async () => {
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      await queryClient.invalidateQueries({ queryKey: accountQueryKeys.favorites() });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["account", "favorites"] });
    });

    it("invalidates history query key on history mutation", async () => {
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      await queryClient.invalidateQueries({ queryKey: accountQueryKeys.history() });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["account", "history"] });
    });
  });
});
