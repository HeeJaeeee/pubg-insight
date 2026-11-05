import { cache } from "react";
import { headers } from "next/headers";
import createClient from "openapi-fetch";
import { dehydrate, QueryClient, type QueryKey } from "@tanstack/react-query";

import type { paths, PlayerSummary, MatchDetail, WeaponAnalyticsCollection } from "@/api/product";
import { productQueryKeys as keys } from "@/api/queryKeys";
import { mapQueryKeys } from "@/api/maps";
import { noticeQueryKeys } from "@/api/notices";
import { patchNoteQueryKeys } from "@/api/patchNotes";
import { buildLoadout } from "@/v2/model/player";

/** Request-scoped, public-only generated client. Never forward cookies or account credentials. */
const api = cache(async () => {
  const ip = (await headers()).get("x-real-ip")?.trim();
  return createClient<paths>({
    baseUrl: process.env.API_INTERNAL_URL || "http://127.0.0.1:8000",
    headers: ip && /^[0-9a-fA-F.:]{2,45}$/.test(ip) ? { "x-real-ip": ip } : {},
    fetch: (request) => fetch(new Request(request, { cache: "no-store", signal: AbortSignal.timeout(8_000) })),
  });
});

async function read<T>(call: () => Promise<{ data?: T; response: Response }>) {
  try {
    const { data, response } = await call();
    return { data, status: response.status, missing: [400, 404, 422].includes(response.status) };
  } catch {
    // A timeout or upstream outage is not evidence that an entity is missing.
    return { data: undefined as T | undefined, status: 503, missing: false };
  }
}

const validPlatform = (platform: string) => ["steam", "kakao", "psn", "xbox"].includes(platform);

export const lookupPlayer = cache(async (platform: string, name: string) => {
  if (!validPlatform(platform) || !name.trim() || name.length > 40) return { data: undefined as PlayerSummary | undefined, status: 404, missing: true };
  const client = await api();
  return read(() => client.GET("/api/v1/players/{platform}/{player_name}", { params: { path: { platform, player_name: name } } }));
});

export const lookupMatch = cache(async (platform: string, matchId: string) => {
  if (!validPlatform(platform) || !matchId || matchId.length > 100) return { data: undefined as MatchDetail | undefined, status: 404, missing: true };
  const client = await api();
  return read(() => client.GET("/api/v1/matches/{platform}/{match_id}", { params: { path: { platform, match_id: matchId } } }));
});

async function seed<T>(client: QueryClient, key: QueryKey, call: () => Promise<{ data?: T; response: Response }>) {
  const result = await read(call);
  if (result.data !== undefined) client.setQueryData(key, result.data);
  return result.data;
}

/** Seed the existing client queries; the existing load gate still decides when analysis is complete. */
export async function playerSnapshot(platform: string, name: string, requestedWeapon: string | null, detail: boolean) {
  const client = new QueryClient();
  const identity = await lookupPlayer(platform, name);
  if (!identity.data) return dehydrate(client);
  client.setQueryData(keys.player(platform, name), identity.data);
  const product = await api();
  const path = { platform, player_name: name };
  await Promise.all([
    seed(client, keys.matches(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/matches", { params: { path } })),
    seed(client, keys.weapons(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/weapons", { params: { path } })),
    seed(client, keys.season(platform, name, "current"), () => product.GET("/api/v1/players/{platform}/{player_name}/seasons/{season_id}", { params: { path: { ...path, season_id: "current" } } })),
    seed(client, keys.ranked(platform, name, "current"), () => product.GET("/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked", { params: { path: { ...path, season_id: "current" } } })),
    seed(client, keys.lifetime(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/lifetime", { params: { path } })),
    ...(detail ? [
      seed(client, keys.combat(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/combat", { params: { path } })),
      seed(client, keys.mastery(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/mastery", { params: { path } })),
    ] : []),
  ]);
  const weapons = client.getQueryData<WeaponAnalyticsCollection>(keys.weapons(platform, name));
  const weapon = requestedWeapon && weapons?.weapons?.some((w) => w.weapon_item_id === requestedWeapon)
    ? requestedWeapon : buildLoadout(weapons).combat[0]?.identity.id;
  if (weapon) await seed(client, keys.attachments(platform, name, weapon), () => product.GET("/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments", { params: { path: { ...path, weapon_item_id: weapon } } }));
  return dehydrate(client);
}

export async function matchSnapshot(platform: string, name: string, matchId: string) {
  const client = new QueryClient();
  const [identity, match] = await Promise.all([lookupPlayer(platform, name), lookupMatch(platform, matchId)]);
  if (identity.data) client.setQueryData(keys.player(platform, name), identity.data);
  if (match.data) client.setQueryData(keys.matchDetail(platform, matchId), match.data);
  return dehydrate(client);
}

export async function mapSnapshot(mapName: string) {
  const client = new QueryClient();
  const product = await api();
  await seed(client, mapQueryKeys.overview(mapName), () => product.GET("/api/v1/maps/{map_name}", { params: { path: { map_name: mapName } } }));
  return dehydrate(client);
}

export async function compareSnapshot(targets: readonly { platform: string; playerName: string }[]) {
  const states = await Promise.all(targets.map((target) => playerSnapshot(target.platform, target.playerName, null, true)));
  return { mutations: [], queries: states.flatMap((state) => state.queries) };
}

export async function publicSnapshot(page: "home" | "notices" | "patch-notes" | "weapons" | "leaderboards", shard = "pc-as") {
  const client = new QueryClient();
  const product = await api();
  await Promise.all([
    ...(page === "home" || page === "notices" ? [seed(client, noticeQueryKeys.public(), () => product.GET("/api/v1/notices"))] : []),
    ...(page === "home" || page === "patch-notes" ? [seed(client, patchNoteQueryKeys.public(), () => product.GET("/api/v1/patch-notes"))] : []),
    ...(page === "home" || page === "leaderboards" ? [seed(client, keys.leaderboard(shard, "squad-fpp"), () => product.GET("/api/v1/leaderboards/{shard}/{game_mode}", { params: { path: { shard, game_mode: "squad-fpp" } } }))] : []),
    ...(page === "home" ? [seed(client, mapQueryKeys.list(), () => product.GET("/api/v1/maps"))] : []),
    ...(page === "weapons" ? [seed(client, ["weapons", "ranking"], () => product.GET("/api/v1/weapons/ranking"))] : []),
  ]);
  return dehydrate(client);
}
