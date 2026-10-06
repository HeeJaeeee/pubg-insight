import { describe, expect, it } from "vitest";

import { survivalNameplate } from "../../src/v2/assets/registry";
import { bestIndexes, buildCompareRows, parseCompareTokens, type ComparePlayerData } from "../../src/v2/model/compare";
import { positionAt, zoneAt } from "../../src/v2/scenes/combat/ReplayView";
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
