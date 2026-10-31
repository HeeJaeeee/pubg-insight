import { queryOptions } from "@tanstack/react-query";

import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { PUBLIC_PRODUCT_GC_TIME_MS, PUBLIC_PRODUCT_STALE_TIME_MS } from "@/api/product";

export type MapOverview = components["schemas"]["MapOverviewResponse"];
export type MapCell = components["schemas"]["MapCell"];
export type MapWeaponStat = components["schemas"]["MapWeaponStat"];
export type MapList = components["schemas"]["MapListResponse"];

export const mapQueryKeys = {
  all: ["maps"] as const,
  list: () => [...mapQueryKeys.all, "list"] as const,
  overview: (mapName: string) => [...mapQueryKeys.all, "overview", mapName] as const,
};

const POLICY = {
  staleTime: PUBLIC_PRODUCT_STALE_TIME_MS,
  gcTime: PUBLIC_PRODUCT_GC_TIME_MS,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: false,
} as const;

function fail(status: number | undefined, fallback: string): never {
  const err = new Error(fallback) as Error & { status?: number };
  err.status = status;
  throw err;
}

/** Collected-match counts per lobby map (Home tiles). */
export async function fetchMapList(): Promise<MapList> {
  const { data, error, response } = await apiClient.GET("/api/v1/maps");
  if (error || !data) fail((response as Response | undefined)?.status, "Failed to fetch maps");
  return data;
}

export async function fetchMapOverview(mapName: string): Promise<MapOverview> {
  const { data, error, response } = await apiClient.GET("/api/v1/maps/{map_name}", { params: { path: { map_name: mapName } } });
  if (error || !data) fail((response as Response | undefined)?.status, "Failed to fetch map overview");
  return data;
}

export function mapListQueryOptions() {
  return queryOptions({ queryKey: mapQueryKeys.list(), queryFn: fetchMapList, ...POLICY });
}

export function mapOverviewQueryOptions(mapName: string) {
  return queryOptions({ queryKey: mapQueryKeys.overview(mapName), queryFn: () => fetchMapOverview(mapName), ...POLICY });
}
