import { queryOptions } from "@tanstack/react-query";

import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { withServiceToken } from "@/api/serviceToken";

/** Administrator view of site traffic from the Apache log summary (role + 2FA, enforced by the API). */
export type TrafficSummary = components["schemas"]["TrafficSummaryResponse"];
export type TrafficWindow = components["schemas"]["TrafficWindow"];

export const trafficQueryKeys = {
  all: ["admin", "traffic"] as const,
};

/** The summary is republished every 5 minutes; a minute of polling is plenty. */
export const TRAFFIC_POLL_MS = 60_000;

/** 404 means the API without this endpoint is still live (either release may go first): no data yet. */
export function resolveTraffic(data: TrafficSummary | undefined, error: unknown, status: number | undefined): TrafficSummary {
  if (status === 404) return { available: false, stale: false };
  if (error || !data) {
    const message = (error as { detail?: { message?: string } } | undefined)?.detail?.message || "Failed to fetch traffic";
    throw Object.assign(new Error(message), { status });
  }
  return data;
}

export async function fetchTraffic(): Promise<TrafficSummary> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/admin/traffic", { headers: { Authorization: `Bearer ${token}` } });
    return resolveTraffic(data, error, response?.status);
  });
}

export function trafficQueryOptions(options: { enabled: boolean }) {
  return queryOptions({
    queryKey: trafficQueryKeys.all,
    queryFn: fetchTraffic,
    enabled: options.enabled,
    retry: false,
    refetchInterval: TRAFFIC_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}
