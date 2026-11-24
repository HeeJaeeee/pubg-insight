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

/**
 * The server holds no acquisition grant, so a pending/stale answer it reads cannot advance anything. It is
 * seeded as already outdated: the browser re-reads it on mount (with its grant), which queues the refresh.
 */
function setSeed(client: QueryClient, key: QueryKey, data: unknown, markOutdated = true) {
  const d = data as { state?: string; pending_match_count?: number } | null;
  const outdated = markOutdated && (d?.state === "pending" || d?.state === "stale" || (d?.pending_match_count ?? 0) > 0);
  client.setQueryData(key, data, outdated ? { updatedAt: 0 } : undefined);
}

async function seed<T>(client: QueryClient, key: QueryKey, call: () => Promise<{ data?: T; response: Response }>, markOutdated = true) {
  const result = await read(call);
  if (result.data !== undefined) setSeed(client, key, result.data, markOutdated);
  return result.data;
}

/** Longest the page's HTML waits for the section reads; whatever has not answered is left to the browser. */
export const SNAPSHOT_READS_BUDGET_MS = 2_500;
const withinBudget = (work: Promise<unknown>) =>
  Promise.race([work, new Promise((resolve) => setTimeout(resolve, SNAPSHOT_READS_BUDGET_MS))]);

/** Players this server answered a lookup for recently; only they get speculative parallel reads (see playerSnapshot). */
const KNOWN_TTL_MS = 10 * 60_000;
const KNOWN_MAX = 2_000;
const knownPlayers = new Map<string, number>();
const knownKey = (platform: string, name: string) => `${platform}:${name.toLowerCase()}`;
const isKnown = (key: string) => (knownPlayers.get(key) ?? 0) > Date.now();
function remember(key: string) {
  knownPlayers.delete(key);
  knownPlayers.set(key, Date.now() + KNOWN_TTL_MS);
  if (knownPlayers.size > KNOWN_MAX) knownPlayers.delete(knownPlayers.keys().next().value!);
}

/**
 * Leaderboard names are real PUBG players, so a click on one is a known player: warm the hint.
 * (Their lookup succeeds, so the API's single-flight shares it with the parallel reads.)
 */
function rememberLeaderboard(shard: string, board: { entries?: { player_name?: string | null }[] } | undefined) {
  const platform = shard === "pc-kakao" ? "kakao" : shard.startsWith("psn-") ? "psn" : shard.startsWith("xbox-") ? "xbox" : "steam";
  for (const e of board?.entries ?? []) if (e.player_name) remember(knownKey(platform, e.player_name));
}

/**
 * Seed the existing client queries; the existing load gate still decides when analysis is complete.
 *
 * The identity check normally comes first and the reads after it. For a player this server resolved
 * in the last minutes the reads start together with the check, which saves one API round trip. It is
 * never done for an unfamiliar name: the API's single-flight does not share a failed lookup, so six
 * parallel reads for a name that does not exist would each go to PUBG.
 */
export async function playerSnapshot(platform: string, name: string, requestedWeapon: string | null, markOutdated = true) {
  const client = new QueryClient();
  const product = await api();
  const path = { platform, player_name: name };
  const key = knownKey(platform, name);
  const reads = async () => {
    const weaponsThenParts = seed(client, keys.weapons(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/weapons", { params: { path } }), markOutdated).then(async (weapons) => {
      const weapon = requestedWeapon && weapons?.weapons?.some((w) => w.weapon_item_id === requestedWeapon)
        ? requestedWeapon : buildLoadout(weapons).combat[0]?.identity.id;
      if (weapon) await seed(client, keys.attachments(platform, name, weapon), () => product.GET("/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments", { params: { path: { ...path, weapon_item_id: weapon } } }), markOutdated);
    });
    await Promise.all([
      weaponsThenParts,
      seed(client, keys.matches(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/matches", { params: { path } }), markOutdated),
      seed(client, keys.season(platform, name, "current"), () => product.GET("/api/v1/players/{platform}/{player_name}/seasons/{season_id}", { params: { path: { ...path, season_id: "current" } } }), markOutdated),
      seed(client, keys.ranked(platform, name, "current"), () => product.GET("/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked", { params: { path: { ...path, season_id: "current" } } }), markOutdated),
      seed(client, keys.lifetime(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/lifetime", { params: { path } }), markOutdated),
      seed(client, keys.combat(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/combat", { params: { path } }), markOutdated),
      seed(client, keys.mastery(platform, name), () => product.GET("/api/v1/players/{platform}/{player_name}/mastery", { params: { path } }), markOutdated),
    ]);
  };
  let identity;
  if (isKnown(key)) {
    [identity] = await Promise.all([lookupPlayer(platform, name), withinBudget(reads())]);
  } else {
    identity = await lookupPlayer(platform, name);
    if (identity.data) await withinBudget(reads());
  }
  if (!identity.data) return dehydrate(new QueryClient());
  remember(key);
  setSeed(client, keys.player(platform, name), identity.data, markOutdated);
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
  const states = await Promise.all(targets.map((target) => playerSnapshot(target.platform, target.playerName, null, false)));
  return { mutations: [], queries: states.flatMap((state) => state.queries) };
}

export async function publicSnapshot(page: "home" | "notices" | "patch-notes" | "weapons" | "leaderboards", shard = "pc-as") {
  const client = new QueryClient();
  const product = await api();
  await Promise.all([
    ...(page === "home" || page === "notices" ? [seed(client, noticeQueryKeys.public(), () => product.GET("/api/v1/notices"))] : []),
    ...(page === "home" || page === "patch-notes" ? [seed(client, patchNoteQueryKeys.public(), () => product.GET("/api/v1/patch-notes"))] : []),
    ...(page === "home" || page === "leaderboards" ? [seed(client, keys.leaderboard(shard, "squad-fpp"), () => product.GET("/api/v1/leaderboards/{shard}/{game_mode}", { params: { path: { shard, game_mode: "squad-fpp" } } })).then((board) => rememberLeaderboard(shard, board))] : []),
    ...(page === "home" ? [seed(client, mapQueryKeys.list(), () => product.GET("/api/v1/maps"))] : []),
    ...(page === "weapons" ? [seed(client, ["weapons", "ranking"], () => product.GET("/api/v1/weapons/ranking"))] : []),
  ]);
  return dehydrate(client);
}
