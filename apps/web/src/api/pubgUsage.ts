import { queryOptions } from "@tanstack/react-query";

import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { withServiceToken } from "@/api/serviceToken";

/** Administrator view of the shared PUBG request budget (role + 2FA, enforced by the API). */
export type PubgUsage = components["schemas"]["PubgUsageResponse"];
export type PubgUsageHour = components["schemas"]["PubgUsageHour"];

export const pubgUsageQueryKeys = {
  all: ["admin", "pubg-usage"] as const,
};

/** The panel refreshes this often while it is on screen. */
export const PUBG_USAGE_POLL_MS = 10_000;

function fail(error: unknown, status: number | undefined, fallback: string): never {
  const detail = (error as { detail?: { code?: string; message?: string } } | undefined)?.detail;
  const err = new Error(detail?.message || fallback) as Error & { status?: number; code?: string };
  err.status = status;
  err.code = detail?.code;
  throw err;
}

export async function fetchPubgUsage(): Promise<PubgUsage> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/admin/pubg-usage", { headers: { Authorization: `Bearer ${token}` } });
    if (error || !data) fail(error, response?.status, "Failed to fetch usage");
    if (typeof data.limit_per_minute !== "number" || !Array.isArray(data.hourly)) fail(undefined, response?.status, "Malformed usage");
    return data;
  });
}

export function pubgUsageQueryOptions(options: { enabled: boolean }) {
  return queryOptions({
    queryKey: pubgUsageQueryKeys.all,
    queryFn: fetchPubgUsage,
    enabled: options.enabled,
    retry: false,
    refetchInterval: PUBG_USAGE_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

/** Sets (or, with null, clears) the per-minute limit override. */
export async function setPubgLimitOverride(limitPerMinute: number | null): Promise<PubgUsage> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.PUT("/api/v1/admin/pubg-usage/limit", {
      headers: { Authorization: `Bearer ${token}` },
      body: { limit_per_minute: limitPerMinute },
    });
    if (error || !data) fail(error, response?.status, "Failed to set limit");
    return data;
  });
}
