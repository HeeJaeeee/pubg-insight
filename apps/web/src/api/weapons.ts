import { queryOptions } from "@tanstack/react-query";

import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { PUBLIC_PRODUCT_GC_TIME_MS, PUBLIC_PRODUCT_STALE_TIME_MS } from "@/api/product";

export type WeaponRanking = components["schemas"]["WeaponRankingResponse"];
export type WeaponRankingItem = components["schemas"]["WeaponRankingItem"];

export async function fetchWeaponRanking(): Promise<WeaponRanking> {
  const { data, error } = await apiClient.GET("/api/v1/weapons/ranking");
  if (error || !data) throw new Error("Failed to fetch weapon ranking");
  return data;
}

export function weaponRankingQueryOptions() {
  return queryOptions({
    queryKey: ["weapons", "ranking"] as const,
    queryFn: fetchWeaponRanking,
    staleTime: PUBLIC_PRODUCT_STALE_TIME_MS,
    gcTime: PUBLIC_PRODUCT_GC_TIME_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    // first aggregate is still computing on the server: look again shortly
    refetchInterval: (q) => (q.state.data && !q.state.data.ready ? 20_000 : false),
  });
}
