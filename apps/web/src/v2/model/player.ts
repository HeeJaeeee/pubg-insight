/**
 * v2 view models: pure derivations from OpenAPI-generated product types.
 * No fetching, no React. Every null upstream value stays null (never fabricated as 0).
 */
import type {
  AttachmentAnalyticsCollection,
  LifetimeSummary,
  RankedSummary,
  RecentMatch,
  SeasonSummary,
  WeaponAnalytics,
  WeaponAnalyticsCollection,
} from "@/api/product";
import {
  ATTACHMENT_SLOT_LABEL,
  ATTACHMENT_SLOT_ORDER,
  isCombatWeapon,
  isExcludedWeaponId,
  resolveAttachment,
  resolveGameMode,
  resolveMap,
  resolveRank,
  resolveWeapon,
  weaponCategoryRank,
  type AttachmentIdentity,
  type AttachmentSlot,
  type GameModeIdentity,
  type RankIdentity,
  type WeaponIdentity,
} from "@/v2/assets/registry";

type SeasonMode = NonNullable<SeasonSummary["game_modes"]>[number];
type RankedMode = NonNullable<RankedSummary["game_modes"]>[number];

function ratio(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (numerator == null || denominator == null || denominator <= 0) return null;
  return numerator / denominator;
}

/* ----------------------------------------------------------------- Identity */

export interface ModeCard {
  key: string;
  mode: GameModeIdentity;
  active: boolean;
  source: "ranked" | "season";
  rounds: number;
  /** PUBG K/D convention: kills / (rounds - wins). */
  kd: number | null;
  avgDamage: number | null;
  top10Rate: number | null;
  winRate: number | null;
  wins: number | null;
  kills: number | null;
  rank: RankIdentity;
  rankPoint: number | null;
  bestRankPoint: number | null;
}

export interface IdentityModel {
  modes: ModeCard[];
  /** The mode the scene leads with: ranked with the most rounds, else the busiest season mode. */
  primaryKey: string | null;
  lifetime: { rounds: number; wins: number | null; kills: number | null } | null;
}

const MODE_ORDER = ["squad-fpp", "squad", "duo-fpp", "duo", "solo-fpp", "solo"];

function seasonCard(mode: SeasonMode): ModeCard {
  const rounds = mode.rounds_played ?? 0;
  const wins = mode.wins ?? null;
  return {
    key: `season:${mode.game_mode}`,
    mode: resolveGameMode(mode.game_mode),
    active: rounds > 0,
    source: "season",
    rounds,
    kd: ratio(mode.kills, rounds - (wins ?? 0)),
    avgDamage: ratio(mode.damage_dealt, rounds),
    top10Rate: ratio(mode.top10s, rounds),
    winRate: ratio(wins, rounds),
    wins,
    kills: mode.kills ?? null,
    rank: resolveRank(null, null),
    rankPoint: null,
    bestRankPoint: null,
  };
}

function rankedCard(mode: RankedMode, season: SeasonMode | undefined): ModeCard {
  const rounds = mode.rounds_played ?? mode.matches_played ?? 0;
  return {
    key: `ranked:${mode.game_mode}`,
    mode: resolveGameMode(mode.game_mode),
    active: rounds > 0,
    source: "ranked",
    rounds,
    kd: ratio(mode.kills, mode.deaths ?? null),
    avgDamage: season ? ratio(season.damage_dealt, season.rounds_played) : null,
    top10Rate: ratio(mode.top10s, rounds),
    winRate: ratio(mode.wins, rounds),
    wins: mode.wins ?? null,
    kills: mode.kills ?? null,
    rank:
      mode.rank_tier || mode.tier || mode.current_rank_point == null
        ? resolveRank(mode.rank_tier, mode.tier)
        : // Ranked activity with RP but no tier from upstream: truthful "tier unknown", never a guessed insignia.
          { ranked: true, tier: "Ranked", subTier: null, label: "RANKED", labelKo: "랭크 (티어 미확인)" },
    rankPoint: mode.current_rank_point ?? null,
    bestRankPoint: mode.best_rank_point ?? null,
  };
}

export function buildIdentity(
  season: SeasonSummary | null | undefined,
  ranked: RankedSummary | null | undefined,
  lifetime: LifetimeSummary | null | undefined,
): IdentityModel {
  const seasonModes = season?.game_modes ?? [];
  const rankedCards = (ranked?.game_modes ?? [])
    .map((m) => rankedCard(m, undefined))
    .filter((c) => c.active);
  const seasonCards = seasonModes.map(seasonCard);
  const order = (key: string) => {
    const i = MODE_ORDER.indexOf(key.split(":")[1] ?? "");
    return i === -1 ? MODE_ORDER.length : i;
  };
  const modes = [...rankedCards, ...seasonCards.sort((a, b) => order(a.key) - order(b.key))];

  const primaryRanked = [...rankedCards].sort((a, b) => b.rounds - a.rounds)[0];
  const primarySeason = [...seasonCards].filter((c) => c.active).sort((a, b) => b.rounds - a.rounds)[0];
  const primaryKey = primaryRanked?.key ?? primarySeason?.key ?? null;

  const lifetimeModes = lifetime?.game_modes ?? [];
  const lifetimeTotal =
    lifetimeModes.length > 0
      ? lifetimeModes.reduce(
          (acc, m) => ({
            rounds: acc.rounds + (m.rounds_played ?? 0),
            wins: m.wins == null ? acc.wins : (acc.wins ?? 0) + m.wins,
            kills: m.kills == null ? acc.kills : (acc.kills ?? 0) + m.kills,
          }),
          { rounds: 0, wins: null as number | null, kills: null as number | null },
        )
      : null;

  return { modes, primaryKey, lifetime: lifetimeTotal };
}

/* --------------------------------------------------------------------- Form */

export type PlacementBand = "win" | "top10" | "mid" | "low" | "unknown";

export interface FormPoint {
  matchId: string;
  index: number;
  placement: number | null;
  band: PlacementBand;
  endedAt: string | null;
  state: RecentMatch["state"];
  /** Official match-document fields (Task 8); null until the match is backfilled. */
  mapKo: string | null;
  modeKo: string | null;
  kills: number | null;
  damage: number | null;
}

export interface FormModel {
  points: FormPoint[];
  known: number;
  wins: number;
  top10Rate: number | null;
  averagePlacement: number | null;
  bestPlacement: number | null;
}

export function placementBand(placement: number | null | undefined): PlacementBand {
  if (placement == null) return "unknown";
  if (placement === 1) return "win";
  if (placement <= 10) return "top10";
  if (placement <= 30) return "mid";
  return "low";
}

export interface FormFilter {
  /** Matches of the selected mode card (newest first, as served). */
  matches: RecentMatch[];
  /** Matches whose match type is not known yet (header not backfilled) — shown as a note. */
  unknown: number;
  /** Total recent matches before filtering. */
  total: number;
}

/**
 * Recent matches belonging to a mode card: ranked cards take `competitive` matches of that mode,
 * normal cards take `official` ones (casual / custom / event matches belong to neither).
 * With no card selected every match is kept.
 */
export function filterFormMatches(matches: readonly RecentMatch[] | null | undefined, card: Pick<ModeCard, "source" | "mode"> | null): FormFilter {
  const all = [...(matches ?? [])];
  if (!card) return { matches: all, unknown: 0, total: all.length };
  const wanted = card.source === "ranked" ? "competitive" : "official";
  const unknown = all.filter((m) => m.match_type == null || m.game_mode == null).length;
  return {
    matches: all.filter((m) => m.match_type === wanted && m.game_mode === card.mode.key),
    unknown,
    total: all.length,
  };
}

/** Oldest → newest, so the ribbon reads left-to-right in time. */
export function buildForm(matches: readonly RecentMatch[] | null | undefined): FormModel {
  const ordered = [...(matches ?? [])].reverse();
  const points = ordered.map<FormPoint>((m, index) => ({
    matchId: m.match_id,
    index,
    placement: m.placement ?? null,
    band: placementBand(m.placement),
    endedAt: m.ended_at ?? null,
    state: m.state,
    mapKo: m.map_name ? resolveMap(m.map_name).nameKo : null,
    modeKo: m.game_mode ? resolveGameMode(m.game_mode).labelKo : null,
    kills: m.kills ?? null,
    damage: m.damage_dealt ?? null,
  }));
  const placed = points.filter((p) => p.placement != null).map((p) => p.placement!);
  return {
    points,
    known: placed.length,
    wins: placed.filter((p) => p === 1).length,
    top10Rate: placed.length ? placed.filter((p) => p <= 10).length / placed.length : null,
    averagePlacement: placed.length ? placed.reduce((a, b) => a + b, 0) / placed.length : null,
    bestPlacement: placed.length ? Math.min(...placed) : null,
  };
}

/* ------------------------------------------------------------------ Loadout */

export interface LoadoutWeapon {
  identity: WeaponIdentity;
  analytics: WeaponAnalytics;
  /** Matches in which the weapon fired at least once (a count — never shown as a share). */
  usageMatches: number;
  /** Matches analysed for this player (the sample the counts come from). */
  sampleMatches: number;
  /** Distinct attacks fired with the weapon (null when the payload predates the metric). */
  attackCount: number | null;
  /** Damage events on other players linked to those attacks. */
  hitCount: number | null;
  kills: number;
  damage: number;
  averagePlacement: number | null;
  top10Rate: number | null;
  damagePerUse: number | null;
}

export interface LoadoutModel {
  /** Guns (main + handgun + special), sorted by use then damage. Drives the stage and film strip. */
  combat: LoadoutWeapon[];
  /** Throwables, melee, utility, and unknown items — secondary strip. */
  utility: LoadoutWeapon[];
  sampleSize: number | null;
}

function toLoadoutWeapon(w: WeaponAnalytics): LoadoutWeapon {
  return {
    identity: resolveWeapon(w.weapon_item_id),
    analytics: w,
    usageMatches: w.usage_match_count,
    sampleMatches: w.provenance?.sample_size ?? 0,
    attackCount: w.attack_count ?? null,
    hitCount: w.hit_count ?? null,
    kills: w.kills,
    damage: w.damage,
    averagePlacement: w.average_placement_when_used ?? null,
    top10Rate: w.top10_rate_when_used ?? null,
    damagePerUse: ratio(w.damage, w.usage_match_count),
  };
}

/**
 * Aliased ids (e.g. Julies_Kar98k → Kar98k) render as their base weapon. When
 * both are present they are merged into the base entry so one weapon never
 * appears twice. Counts are summed; match counts are capped at the sample
 * (a match using both counts once at most); per-use rates are usage-weighted.
 */
/** Identity of a weapon across aliased ids (the key mergeAliases groups by). */
export function weaponKey(identity: WeaponIdentity): string {
  return identity.known ? `${identity.name}|${identity.render?.src ?? identity.icon?.src ?? identity.id}` : identity.id;
}

function mergeAliases(weapons: LoadoutWeapon[]): LoadoutWeapon[] {
  const byName = new Map<string, LoadoutWeapon>();
  const out: LoadoutWeapon[] = [];
  for (const w of weapons) {
    const key = weaponKey(w.identity);
    const prev = byName.get(key);
    if (!prev) {
      byName.set(key, w);
      out.push(w);
      continue;
    }
    // keep the id with its own attachment analytics: prefer the non-aliased (plain) id
    const primary = prev.identity.id.length <= w.identity.id.length ? prev : w;
    const weighted = (a: number | null, wa: number, b: number | null, wb: number) =>
      a == null ? b : b == null ? a : (a * wa + b * wb) / (wa + wb || 1);
    const sampleMatches = Math.max(prev.sampleMatches, w.sampleMatches);
    const usageMatches = Math.min(prev.usageMatches + w.usageMatches, sampleMatches || Infinity);
    const merged: LoadoutWeapon = {
      ...primary,
      usageMatches,
      sampleMatches,
      attackCount: prev.attackCount == null || w.attackCount == null ? (prev.attackCount ?? w.attackCount) : prev.attackCount + w.attackCount,
      hitCount: prev.hitCount == null || w.hitCount == null ? (prev.hitCount ?? w.hitCount) : prev.hitCount + w.hitCount,
      kills: prev.kills + w.kills,
      damage: prev.damage + w.damage,
      averagePlacement: weighted(prev.averagePlacement, prev.usageMatches, w.averagePlacement, w.usageMatches),
      top10Rate: weighted(prev.top10Rate, prev.usageMatches, w.top10Rate, w.usageMatches),
      damagePerUse: ratio(prev.damage + w.damage, usageMatches),
    };
    byName.set(key, merged);
    out[out.indexOf(prev)] = merged;
  }
  return out;
}

export function buildLoadout(collection: WeaponAnalyticsCollection | null | undefined): LoadoutModel {
  const all = mergeAliases(
    (collection?.weapons ?? []).filter((w) => !isExcludedWeaponId(w.weapon_item_id)).map(toLoadoutWeapon),
  );
  const byRelevance = (a: LoadoutWeapon, b: LoadoutWeapon) =>
    weaponCategoryRank(a.identity) - weaponCategoryRank(b.identity) ||
    b.usageMatches - a.usageMatches ||
    b.damage - a.damage;
  const isGun = (w: LoadoutWeapon) => isCombatWeapon(w.identity) || w.identity.weaponClass === "SPECIAL";
  // An unknown id that dealt damage is shown as an inspectable (unknown) weapon, after the known guns.
  const isUnknownCombat = (w: LoadoutWeapon) => !w.identity.known && w.damage > 0;
  const byUse = (a: LoadoutWeapon, b: LoadoutWeapon) => b.usageMatches - a.usageMatches || b.damage - a.damage;
  return {
    combat: [...all.filter(isGun).sort(byUse), ...all.filter(isUnknownCombat).sort(byUse)],
    utility: all.filter((w) => !isGun(w) && !isUnknownCombat(w)).sort(byRelevance),
    sampleSize: collection?.provenance?.sample_size ?? null,
  };
}

/* -------------------------------------------------------------- Attachments */

export interface AttachmentChoice {
  identity: AttachmentIdentity;
  /** attachment_item_id as served (comparison operands use the raw id). */
  rawId: string;
  usageMatches: number;
  weaponMatches: number;
  usageRate: number | null;
  averagePlacement: number | null;
  top10Rate: number | null;
}

export interface AttachmentSlotGroup {
  slot: AttachmentSlot;
  label: string;
  choices: AttachmentChoice[];
}

/** Groups by physical slot; within a slot the most-used attachment first. */
export function buildAttachmentSlots(collection: AttachmentAnalyticsCollection | null | undefined): AttachmentSlotGroup[] {
  const groups = new Map<AttachmentSlot, AttachmentChoice[]>();
  for (const a of collection?.attachments ?? []) {
    const identity = resolveAttachment(a.attachment_item_id);
    const list = groups.get(identity.slot) ?? [];
    list.push({
      identity,
      rawId: a.attachment_item_id,
      usageMatches: a.attachment_usage_match_count,
      weaponMatches: a.weapon_usage_match_count,
      usageRate: a.attachment_usage_rate ?? null,
      averagePlacement: a.average_placement_when_used ?? null,
      top10Rate: a.top10_rate_when_used ?? null,
    });
    groups.set(identity.slot, list);
  }
  return ATTACHMENT_SLOT_ORDER.filter((slot) => groups.has(slot)).map((slot) => ({
    slot,
    label: ATTACHMENT_SLOT_LABEL[slot],
    choices: groups.get(slot)!.sort((a, b) => b.usageMatches - a.usageMatches),
  }));
}

/* ------------------------------------------------------------------ format */

/** "14분 00초" / "14m 00s". Rounds the total first so 839.6s never renders as "13분 60초". */
export function formatDuration(totalSeconds: number, locale: string): string {
  const total = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, "0");
  return locale.startsWith("ko") ? `${m}분 ${s}초` : `${m}m ${s}s`;
}
export const fmt = {
  int: (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("ko-KR")),
  dec: (v: number | null | undefined, d = 2) =>
    v == null ? "—" : v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d }),
  pct: (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}`),
  place: (v: number | null | undefined) => (v == null ? "—" : `#${v < 10 ? v.toFixed(1).replace(/\.0$/, "") : Math.round(v)}`),
};
