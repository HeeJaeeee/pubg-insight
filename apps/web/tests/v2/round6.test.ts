import { describe, expect, it } from "vitest";

import { survivalNameplate } from "../../src/v2/assets/registry";
import { bestIndexes, buildCompareRows, parseCompareTokens, type ComparePlayerData } from "../../src/v2/model/compare";
import { deathTimesOf, playerStateAt, positionAt, zoneAt } from "../../src/v2/scenes/combat/ReplayView";
import { platformOfShard } from "../../src/v2/scenes/leaderboard/LeaderboardScene";
import { masteryWeaponColumns } from "../../src/v2/scenes/mastery/MasteryPanel";

describe("2D replay math", () => {
  const route = [
    { t: 100, x: 0, y: 0 },
    { t: 110, x: 100, y: 50 },
    { t: 130, x: 100, y: 250 },
  ];
  it("interpolates along the route and holds the last point", () => {
    expect(positionAt(route, 90)).toBeNull();
    expect(positionAt(route, 105)).toEqual({ x: 50, y: 25 });
    expect(positionAt(route, 120)).toEqual({ x: 100, y: 150 });
    expect(positionAt(route, 999)).toEqual({ x: 100, y: 250 });
    expect(positionAt([], 10)).toBeNull();
  });
  it("holds still across a long sample gap instead of sliding", () => {
    const gap = [{ t: 100, x: 0, y: 0 }, { t: 400, x: 3000, y: 0 }];
    expect(positionAt(gap, 250)).toEqual({ x: 0, y: 0 });
    expect(positionAt(gap, 400)).toEqual({ x: 3000, y: 0 });
  });
  it("tracks death and respawn from the death list", () => {
    const life = [{ t: 100, x: 0, y: 0 }, { t: 110, x: 10, y: 0 }, { t: 500, x: 900, y: 0 }, { t: 510, x: 910, y: 0 }];
    const at = (t: number) => playerStateAt(life, { times: [112, 480], legacy: false }, t, (d) => (d === 112 ? { x: 11, y: 1 } : null));
    expect(at(105)).toEqual({ pos: { x: 5, y: 0 }, dead: false });
    expect(at(300)).toEqual({ pos: { x: 11, y: 1 }, dead: true });
    expect(at(490)).toEqual({ pos: { x: 10, y: 0 }, dead: true });
    expect(at(505)).toEqual({ pos: { x: 905, y: 0 }, dead: false });
    expect(playerStateAt(life, { times: [], legacy: false }, 505).dead).toBe(false);
  });
  it("keeps a legacy player dead even when the old route has corpse samples", () => {
    const old = [{ t: 100, x: 0, y: 0 }, { t: 120, x: 20, y: 0 }, { t: 140, x: 20, y: 0 }];
    const state = (t: number) => playerStateAt(old, deathTimesOf({ death_seconds: 110 }), t);
    expect(state(105)).toEqual({ pos: { x: 5, y: 0 }, dead: false });
    expect(state(135)).toEqual({ pos: { x: 10, y: 0 }, dead: true });
  });
  it("interpolates a long gap of a living player but holds before a death inside the segment", () => {
    const veh = [{ t: 100, x: 0, y: 0 }, { t: 190, x: 1800, y: 0 }, { t: 200, x: 2000, y: 0 }];
    const alive = { times: [] as number[], legacy: false };
    expect(playerStateAt(veh, alive, 145)).toEqual({ pos: { x: 900, y: 0 }, dead: false });
    expect(playerStateAt(veh, { times: [150], legacy: false }, 120)).toEqual({ pos: { x: 0, y: 0 }, dead: false });
    expect(playerStateAt(veh, { times: [], legacy: true }, 145)).toEqual({ pos: { x: 0, y: 0 }, dead: false });
  });
  it("falls back to death_seconds for older payloads", () => {
    expect(deathTimesOf({ death_seconds: 40 })).toEqual({ times: [40], legacy: true });
    expect(deathTimesOf({ death_seconds: null })).toEqual({ times: [], legacy: true });
    expect(deathTimesOf({ death_seconds: 90, death_times: [40, 90] })).toEqual({ times: [40, 90], legacy: false });
  });
  it("picks the latest zone sample", () => {
    const zones = [{ t: 10 }, { t: 50 }, { t: 90 }];
    expect(zoneAt(zones, 5)).toBeNull();
    expect(zoneAt(zones, 60)).toEqual({ t: 50 });
  });
});

describe("compare", () => {
  const player = (name: string, rounds: number, wins: number, kills: number, dmg: number): ComparePlayerData => ({
    key: name,
    platform: "steam",
    playerName: name,
    season: { game_modes: [{ game_mode: "squad-fpp", rounds_played: rounds, wins, kills, damage_dealt: dmg }] } as never,
    ranked: null,
    matches: null,
    weapons: null,
    mastery: null,
  });
  it("marks the best value per row and never ranks missing values", () => {
    const rows = buildCompareRows([player("a", 100, 10, 200, 20_000), player("b", 50, 10, 60, 12_000)], "squad-fpp");
    const win = rows.find((r) => r.key === "winRate")!;
    expect(bestIndexes(win)).toEqual([1]); // 20% > 10%
    const dmg = rows.find((r) => r.key === "dmg")!;
    expect(bestIndexes(dmg)).toEqual([1]); // 240 > 200
    expect(bestIndexes(rows.find((r) => r.key === "rp")!)).toEqual([]); // no ranked data
    expect(bestIndexes(rows.find((r) => r.key === "rounds")!)).toEqual([]); // "none" rows are not ranked
  });
  it("parses ≤ 4 unique platform:name tokens", () => {
    expect(parseCompareTokens(["steam:A", "steam:a", "kakao:B", "stadia:X", "C", "xbox:D", "psn:E"])).toEqual([
      { platform: "steam", playerName: "A" },
      { platform: "kakao", playerName: "B" },
      { platform: "steam", playerName: "C" },
      { platform: "xbox", playerName: "D" },
    ]);
  });
});

describe("leaderboard + mastery", () => {
  it("maps shards to player-page platforms", () => {
    expect(platformOfShard("pc-kakao")).toBe("kakao");
    expect(platformOfShard("pc-as")).toBe("steam");
    expect(platformOfShard("psn-eu")).toBe("psn");
    expect(platformOfShard("xbox-na")).toBe("xbox");
  });
  it("uses api-assets nameplates by level bracket and none where unpublished", () => {
    expect(survivalNameplate(214)?.src).toMatch(/Nameplates\/Level_210\./);
    expect(survivalNameplate(5)).toBeUndefined();
    expect(survivalNameplate(100)).toBeUndefined();
  });
  it("adds a mastery level column keyed by weapon id", () => {
    const [col] = masteryWeaponColumns({ weapons: [{ weapon_item_id: "Item_Weapon_AK47_C", level: 42 }] } as never);
    expect(col!.value("Item_Weapon_AK47_C")).toBe(42);
    expect(col!.value("Item_Weapon_HK416_C")).toBeNull();
  });
});
