/**
 * Player comparison rows — pure derivations from the same generated product types the player
 * page uses. A missing value stays null and is never counted as "best".
 */
import type { PlayerMastery, RankedSummary, RecentMatches, SeasonSummary, WeaponAnalyticsCollection } from "@/api/product";
import { resolveRank, resolveWeapon, type RankIdentity } from "@/v2/assets/registry";
import { buildLoadout, fmt, formatDuration, weaponKey, type LoadoutWeapon } from "@/v2/model/player";

export interface ComparePlayerData {
  key: string;
  platform: string;
  playerName: string;
  season: SeasonSummary | null | undefined;
  ranked: RankedSummary | null | undefined;
  matches: RecentMatches | null | undefined;
  weapons: WeaponAnalyticsCollection | null | undefined;
  mastery: PlayerMastery | null | undefined;
}

export interface CompareRow {
  key: string;
  group: string;
  label: string;
  /** "high" = bigger is better, "low" = smaller is better, "none" = not ranked. */
  better: "high" | "low" | "none";
  values: (number | null)[];
  format: (v: number | null) => string;
}

const ratio = (n: number | null | undefined, d: number | null | undefined) => (n == null || !d ? null : n / d);
const pct = (v: number | null) => (v == null ? "—" : `${fmt.pct(v)}%`);
const dec = (v: number | null) => (v == null ? "—" : v.toFixed(2));
const int = (v: number | null) => fmt.int(v);

export function compareModes(players: readonly ComparePlayerData[]): string[] {
  const set = new Set<string>();
  for (const p of players) for (const m of p.season?.game_modes ?? []) if ((m.rounds_played ?? 0) > 0) set.add(m.game_mode);
  const order = ["squad-fpp", "squad", "duo-fpp", "duo", "solo-fpp", "solo"];
  const idx = (m: string) => (order.includes(m) ? order.indexOf(m) : order.length);
  return [...set].sort((a, b) => idx(a) - idx(b) || a.localeCompare(b));
}

export function buildCompareRows(players: readonly ComparePlayerData[], mode: string, locale = "ko"): CompareRow[] {
  // a mode with no rounds has no stats (0m longest kill is "no data", not a real value)
  const season = players.map((p) => {
    const m = p.season?.game_modes?.find((g) => g.game_mode === mode) ?? null;
    return m && (m.rounds_played ?? 0) > 0 ? m : null;
  });
  const ranked = players.map((p) => p.ranked?.game_modes?.find((m) => m.game_mode === mode) ?? null);
  const recent = players.map((p) => {
    const placed = (p.matches?.matches ?? []).map((m) => m.placement).filter((v): v is number => v != null);
    return placed.length ? placed.reduce((a, b) => a + b, 0) / placed.length : null;
  });
  const recentKills = players.map((p) => {
    const ks = (p.matches?.matches ?? []).map((m) => m.kills).filter((v): v is number => v != null);
    return ks.length ? ks.reduce((a, b) => a + b, 0) / ks.length : null;
  });
  return [
    { key: "rounds", group: "이번 시즌 일반전", label: "경기", better: "none", values: season.map((s) => s?.rounds_played ?? null), format: int },
    { key: "winRate", group: "이번 시즌 일반전", label: "승률", better: "high", values: season.map((s) => ratio(s?.wins, s?.rounds_played)), format: pct },
    { key: "top10", group: "이번 시즌 일반전", label: "TOP 10", better: "high", values: season.map((s) => ratio(s?.top10s, s?.rounds_played)), format: pct },
    {
      key: "kd",
      group: "이번 시즌 일반전",
      label: "K/D",
      better: "high",
      values: season.map((s) => (s?.rounds_played ? ratio(s.kills, s.rounds_played - (s.wins ?? 0)) : null)),
      format: dec,
    },
    { key: "dmg", group: "이번 시즌 일반전", label: "평균 딜량", better: "high", values: season.map((s) => ratio(s?.damage_dealt, s?.rounds_played)), format: int },
    { key: "hs", group: "이번 시즌 일반전", label: "헤드샷 킬 비율", better: "high", values: season.map((s) => ratio(s?.headshot_kills, s?.kills)), format: pct },
    { key: "longest", group: "이번 시즌 일반전", label: "최장 킬", better: "high", values: season.map((s) => s?.longest_kill ?? null), format: (v) => (v == null ? "—" : `${fmt.int(v)}m`) },
    {
      key: "survive",
      group: "이번 시즌 일반전",
      label: "평균 생존",
      better: "high",
      values: season.map((s) => ratio(s?.time_survived, s?.rounds_played)),
      format: (v) => (v == null ? "—" : formatDuration(v, locale)),
    },
    { key: "rp", group: "랭크", label: "RP", better: "high", values: ranked.map((r) => r?.current_rank_point ?? null), format: int },
    { key: "rkda", group: "랭크", label: "K/D", better: "high", values: ranked.map((r) => ratio(r?.kills, r?.deaths)), format: dec },
    { key: "rwin", group: "랭크", label: "승률", better: "high", values: ranked.map((r) => ratio(r?.wins, r?.rounds_played ?? r?.matches_played)), format: pct },
    { key: "recentPlace", group: "최근 경기", label: "평균 순위", better: "low", values: recent, format: (v) => (v == null ? "—" : `#${v.toFixed(1)}`) },
    { key: "recentKills", group: "최근 경기", label: "평균 킬", better: "high", values: recentKills, format: dec },
    { key: "survival", group: "마스터리", label: "생존 마스터리", better: "high", values: players.map((p) => p.mastery?.survival?.level ?? null), format: (v) => (v == null ? "—" : `Lv.${v}`) },
  ];
}

/** Index of the best value per row (ties → all tied indexes), or [] when fewer than 2 values exist. */
export function bestIndexes(row: CompareRow): number[] {
  if (row.better === "none") return [];
  const present = row.values.map((v, i) => [v, i] as const).filter(([v]) => v != null) as [number, number][];
  if (present.length < 2) return [];
  const target = row.better === "high" ? Math.max(...present.map(([v]) => v)) : Math.min(...present.map(([v]) => v));
  return present.filter(([v]) => v === target).map(([, i]) => i);
}

export function rankOf(p: ComparePlayerData, mode: string): RankIdentity {
  const r = p.ranked?.game_modes?.find((m) => m.game_mode === mode);
  return resolveRank(r?.rank_tier, r?.tier);
}

export function topWeapon(p: ComparePlayerData) {
  const w = buildLoadout(p.weapons).combat[0];
  return w ? { identity: resolveWeapon(w.identity.id), kills: w.kills, damagePerUse: w.damagePerUse } : null;
}

const WEAPON_GROUP = "선택한 무기 (최근 경기, 모든 모드)";

/** Each player's main weapon, deduplicated (aliased ids count as one weapon), in player order. */
export function weaponChoices(players: readonly ComparePlayerData[]) {
  const seen = new Set<string>();
  const out: { key: string; identity: ReturnType<typeof resolveWeapon> }[] = [];
  for (const p of players) {
    const w = buildLoadout(p.weapons).combat[0];
    if (!w) continue;
    const key = weaponKey(w.identity);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ key, identity: resolveWeapon(w.identity.id) });
  }
  return out;
}

/** Per-use rows for one weapon; a player who never used it gets null (never best). */
export function buildWeaponRows(players: readonly ComparePlayerData[], key: string): CompareRow[] {
  const ws: (LoadoutWeapon | null)[] = players.map((p) => buildLoadout(p.weapons).combat.find((w) => weaponKey(w.identity) === key) ?? null);
  const used = ws.map((w) => (w && w.usageMatches > 0 ? w : null));
  const row = (k: string, label: string, better: CompareRow["better"], pick: (w: LoadoutWeapon) => number | null, format: CompareRow["format"]): CompareRow => ({
    key: `w-${k}`,
    group: WEAPON_GROUP,
    label,
    better,
    values: used.map((w) => (w ? pick(w) : null)),
    format,
  });
  return [
    row("uses", "사용한 경기", "none", (w) => w.usageMatches, int),
    row("kills", "경기당 킬", "high", (w) => ratio(w.kills, w.usageMatches), dec),
    row("damage", "경기당 딜량", "high", (w) => w.damagePerUse, int),
    row("placement", "사용 시 평균 순위", "low", (w) => w.averagePlacement, (v) => (v == null ? "—" : `#${v.toFixed(1)}`)),
    row("top10", "사용 시 TOP 10", "high", (w) => w.top10Rate, pct),
  ];
}

/** `steam:Name` URL tokens (≤ 4, deduplicated, case-insensitive). */
export function parseCompareTokens(tokens: readonly string[]): { platform: string; playerName: string }[] {
  const seen = new Set<string>();
  const out: { platform: string; playerName: string }[] = [];
  for (const t of tokens) {
    const i = t.indexOf(":");
    const platform = i > 0 ? t.slice(0, i) : "steam";
    const playerName = (i > 0 ? t.slice(i + 1) : t).trim();
    if (!playerName || !["steam", "kakao", "xbox", "psn"].includes(platform)) continue;
    const key = `${platform}:${playerName.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ platform, playerName });
    if (out.length === 4) break;
  }
  return out;
}
