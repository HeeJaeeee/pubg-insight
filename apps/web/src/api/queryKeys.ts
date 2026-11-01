/**
 * Stable query keys for PUBG Insight product data queries.
 */
export const productQueryKeys = {
  all: ["product"] as const,
  players: () => [...productQueryKeys.all, "players"] as const,
  player: (platform: string, playerName: string) =>
    [...productQueryKeys.players(), platform, playerName] as const,
  matches: (platform: string, playerName: string) =>
    [...productQueryKeys.player(platform, playerName), "matches"] as const,
  matchDetail: (platform: string, matchId: string) =>
    [...productQueryKeys.all, "matches", platform, matchId] as const,
  matchCombat: (platform: string, matchId: string, accountId: string | null) =>
    [...productQueryKeys.matchDetail(platform, matchId), "combat", accountId ?? "-"] as const,
  combat: (platform: string, playerName: string) =>
    [...productQueryKeys.player(platform, playerName), "combat"] as const,
  matchReplay: (platform: string, matchId: string, accountId: string | null) =>
    [...productQueryKeys.matchDetail(platform, matchId), "replay", accountId ?? "-"] as const,
  mastery: (platform: string, playerName: string) =>
    [...productQueryKeys.player(platform, playerName), "mastery"] as const,
  refresh: (platform: string, playerName: string) =>
    [...productQueryKeys.all, "refresh", platform, playerName] as const,
  leaderboard: (shard: string, gameMode: string) =>
    [...productQueryKeys.all, "leaderboards", shard, gameMode] as const,
  season: (platform: string, playerName: string, seasonId: string) =>
    [...productQueryKeys.player(platform, playerName), "season", seasonId] as const,
  ranked: (platform: string, playerName: string, seasonId: string) =>
    [...productQueryKeys.player(platform, playerName), "ranked", seasonId] as const,
  lifetime: (platform: string, playerName: string) =>
    [...productQueryKeys.player(platform, playerName), "lifetime"] as const,
  weapons: (platform: string, playerName: string) =>
    [...productQueryKeys.player(platform, playerName), "weapons"] as const,
  attachments: (platform: string, playerName: string, weaponItemId: string) =>
    [
      ...productQueryKeys.weapons(platform, playerName),
      weaponItemId,
      "attachments",
    ] as const,
};

/**
 * Stable query keys for PUBG Insight account persistence queries.
 */
export const accountQueryKeys = {
  all: ["account"] as const,
  preferences: () => [...accountQueryKeys.all, "preferences"] as const,
  favorites: () => [...accountQueryKeys.all, "favorites"] as const,
  history: () => [...accountQueryKeys.all, "history"] as const,
  comparisons: () => [...accountQueryKeys.all, "comparisons"] as const,
  archive: () => [...accountQueryKeys.all, "archive"] as const,
  rankHistory: (platform: string, accountId: string) => [...accountQueryKeys.all, "rank-history", platform, accountId] as const,
};

