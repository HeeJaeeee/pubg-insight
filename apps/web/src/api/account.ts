import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { accountQueryKeys } from "@/api/queryKeys";
import { withServiceToken } from "@/api/serviceToken";
import type { components } from "../../../../contracts/generated/api.d.ts";

export type AccountPreferences = components["schemas"]["AccountPreferencesResponse"];
export type UpdatePreferencesPayload = components["schemas"]["UpdatePreferencesRequest"];
export type DefaultPlayerInfo = components["schemas"]["DefaultPlayerInfo"];
export type FavoritePlayer = components["schemas"]["FavoritePlayerItem"];
export type FavoritePlayers = components["schemas"]["FavoritePlayersResponse"];
export type AddFavoritePayload = components["schemas"]["AddFavoriteRequest"];
export type RecentPlayerSearch = components["schemas"]["RecentPlayerSearchItem"];
export type RecentPlayerSearches = components["schemas"]["RecentPlayerSearchesResponse"];
export type RecordSearchPayload = components["schemas"]["RecordSearchRequest"];
export type AccountOperationStatus = components["schemas"]["AccountOperationStatus"];
export type ArchiveStatus = components["schemas"]["ArchiveStatusResponse"];
export type ArchivedPlayer = components["schemas"]["ArchivedPlayerItem"];
export type RankHistory = components["schemas"]["RankHistoryResponse"];
export type RankHistoryPoint = components["schemas"]["RankHistoryPoint"];

export async function getPreferences(): Promise<AccountPreferences> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/me/preferences", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to fetch preferences"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function updatePreferences(
  payload: UpdatePreferencesPayload
): Promise<AccountPreferences> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.PUT("/api/v1/me/preferences", {
      headers: { Authorization: `Bearer ${token}` },
      body: payload,
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to update preferences"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function getFavorites(): Promise<FavoritePlayers> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/me/favorites", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to fetch favorites"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function addFavorite(
  platform: string,
  accountId: string
): Promise<FavoritePlayer> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.POST("/api/v1/me/favorites", {
      headers: { Authorization: `Bearer ${token}` },
      body: { platform, account_id: accountId },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to add favorite"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function removeFavorite(
  platform: string,
  accountId: string
): Promise<AccountOperationStatus> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.DELETE(
      "/api/v1/me/favorites/{platform}/{account_id}",
      {
        headers: { Authorization: `Bearer ${token}` },
        params: { path: { platform, account_id: accountId } },
      }
    );
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to remove favorite"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function getHistory(): Promise<RecentPlayerSearches> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/me/history", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to fetch history"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function recordHistory(
  platform: string,
  accountId: string
): Promise<RecentPlayerSearch> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.POST("/api/v1/me/history", {
      headers: { Authorization: `Bearer ${token}` },
      body: { platform, account_id: accountId },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to record history"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function clearHistory(): Promise<AccountOperationStatus> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.DELETE("/api/v1/me/history", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to clear history"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export async function deleteAccountData(): Promise<AccountOperationStatus> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.DELETE("/api/v1/me/account-data", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      const err = new Error(
        (error as any)?.detail?.message || (error as any)?.message || "Failed to delete account data"
      );
      (err as any).status = response?.status;
      (err as any).error = error;
      throw err;
    }
    return data;
  });
}

export function preferencesQueryOptions(options?: { enabled?: boolean }) {
  return queryOptions({
    queryKey: accountQueryKeys.preferences(),
    queryFn: () => getPreferences(),
    enabled: options?.enabled,
  });
}

export function favoritesQueryOptions(options?: { enabled?: boolean }) {
  return queryOptions({
    queryKey: accountQueryKeys.favorites(),
    queryFn: () => getFavorites(),
    enabled: options?.enabled,
  });
}

export function historyQueryOptions(options?: { enabled?: boolean }) {
  return queryOptions({
    queryKey: accountQueryKeys.history(),
    queryFn: () => getHistory(),
    enabled: options?.enabled,
  });
}


async function getArchiveStatus(): Promise<ArchiveStatus> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/me/archive", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      const err = new Error("Failed to fetch archive status");
      (err as any).status = response?.status;
      throw err;
    }
    return data;
  });
}

async function getRankHistory(platform: string, accountId: string): Promise<RankHistory> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/me/rank-history", {
      headers: { Authorization: `Bearer ${token}` },
      params: { query: { platform, account_id: accountId } },
    });
    if (error || !data) {
      const err = new Error("Failed to fetch rank history");
      (err as any).status = response?.status;
      throw err;
    }
    return data;
  });
}

export function archiveQueryOptions(options?: { enabled?: boolean }) {
  return queryOptions({
    queryKey: accountQueryKeys.archive(),
    queryFn: () => getArchiveStatus(),
    enabled: options?.enabled,
  });
}

export function rankHistoryQueryOptions(platform: string, accountId: string, options?: { enabled?: boolean }) {
  return queryOptions({
    queryKey: accountQueryKeys.rankHistory(platform, accountId),
    queryFn: () => getRankHistory(platform, accountId),
    enabled: options?.enabled,
  });
}
