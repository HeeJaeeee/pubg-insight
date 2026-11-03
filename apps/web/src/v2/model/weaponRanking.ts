import type { WeaponRankingItem } from "@/api/weapons";
import { resolveWeapon, type WeaponClass, type WeaponIdentity } from "@/v2/assets/registry";

export const RANKING_CLASSES = ["AR", "SMG", "SR", "DMR", "SG"] as const satisfies readonly WeaponClass[];
export type RankingClass = (typeof RANKING_CLASSES)[number];

export interface RankedWeapon {
  identity: WeaponIdentity;
  uses: number;
  /** Share of this class's weapon-use records (sums to 1 within the class). */
  share: number;
  kills: number;
  killsPerUse: number;
  damagePerUse: number;
  averagePlacement: number | null;
  top10Rate: number | null;
}

/**
 * Groups API rows by registry class, merges named variants that resolve to the same weapon name
 * (use-weighted placement / top 10), and computes within-class shares. Unknown ids and other classes drop out.
 */
export function rankByClass(items: readonly WeaponRankingItem[]): Record<RankingClass, RankedWeapon[]> {
  const out = Object.fromEntries(RANKING_CLASSES.map((c) => [c, [] as RankedWeapon[]])) as Record<RankingClass, RankedWeapon[]>;
  type Acc = { identity: WeaponIdentity; uses: number; kills: number; damage: number; place: number; placeN: number; top: number; topN: number };
  const merged = new Map<string, Acc>();
  for (const it of items) {
    const identity = resolveWeapon(it.weapon_item_id);
    const cls = identity.weaponClass as RankingClass | null;
    if (!identity.known || !cls || !RANKING_CLASSES.includes(cls)) continue;
    const key = `${cls}:${identity.name}`;
    const a = merged.get(key) ?? { identity, uses: 0, kills: 0, damage: 0, place: 0, placeN: 0, top: 0, topN: 0 };
    a.uses += it.uses;
    a.kills += it.kills;
    a.damage += it.damage;
    if (it.average_placement != null) { a.place += it.average_placement * it.uses; a.placeN += it.uses; }
    if (it.top10_rate != null) { a.top += it.top10_rate * it.uses; a.topN += it.uses; }
    merged.set(key, a);
  }
  for (const [key, a] of merged) {
    out[key.slice(0, key.indexOf(":")) as RankingClass].push({
      identity: a.identity,
      uses: a.uses,
      share: 0,
      kills: a.kills,
      killsPerUse: a.kills / a.uses,
      damagePerUse: a.damage / a.uses,
      averagePlacement: a.placeN ? a.place / a.placeN : null,
      top10Rate: a.topN ? a.top / a.topN : null,
    });
  }
  for (const c of RANKING_CLASSES) {
    const total = out[c].reduce((s, w) => s + w.uses, 0);
    for (const w of out[c]) w.share = total ? w.uses / total : 0;
    out[c].sort((x, y) => y.uses - x.uses);
  }
  return out;
}
