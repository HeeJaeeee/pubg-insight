import { describe, expect, it } from "vitest";

import { buildAttachmentSlots, buildForm, buildIdentity, buildLoadout, placementBand } from "../../src/v2/model/player";

const weapon = (id: string, use: number, damage: number, kills = 0) => ({
  weapon_item_id: id,
  valid_match_count: 20,
  usage_match_count: use,
  usage_rate: 1,
  attack_count: use * 10,
  hit_count: use * 4,
  kills,
  damage,
  average_placement_when_used: 8,
  top10_rate_when_used: 0.5,
  provenance: { sample_size: 20 },
});

describe("buildLoadout", () => {
  it("leads with guns, not throwables or unknown items, even when those are used more often", () => {
    const model = buildLoadout({
      platform: "steam",
      player_name: "p",
      state: "ready",
      provenance: null,
      weapons: [
        weapon("Item_Weapon_PackageFlare_C", 14, 0),
        weapon("Item_Weapon_Grenade_C", 11, 169, 1),
        weapon("Item_Weapon_Kar98k_C", 6, 2178, 3),
        weapon("Item_Weapon_AUG_C", 5, 1655, 13),
      ],
    } as never);
    expect(model.combat.map((w) => w.identity.id)).toEqual(["Item_Weapon_Kar98k_C", "Item_Weapon_AUG_C"]);
    expect(model.utility.map((w) => w.identity.id)).toEqual(["Item_Weapon_Grenade_C", "Item_Weapon_PackageFlare_C"]);
    // user decision: care-package flare is presented as the Flare Gun (a utility, never the lead gun)
    expect(model.utility[1]!.identity.known).toBe(true);
    expect(model.utility[1]!.identity.category).toBe("utility");
  });

  it("drops non-combat items and merges Julies_Kar98k into Kar98k", () => {
    const model = buildLoadout({
      platform: "steam",
      player_name: "p",
      state: "ready",
      provenance: null,
      weapons: [
        weapon("Item_Weapon_Juju_C", 20, 0),
        weapon("Item_Weapon_Kar98k_C", 6, 600, 3),
        weapon("Item_Weapon_Julies_Kar98k_C", 2, 200, 1),
      ],
    } as never);
    const all = [...model.combat, ...model.utility];
    expect(all.map((w) => w.identity.id)).toEqual(["Item_Weapon_Kar98k_C"]);
    expect(all[0]!.kills).toBe(4);
    expect(all[0]!.damage).toBe(800);
    expect(all[0]!.usageMatches).toBe(8);
    // counts are summed across aliases; the analysed-sample size is not a usage denominator
    expect(all[0]!.attackCount).toBe(80);
    expect(all[0]!.hitCount).toBe(32);
    expect(all[0]!.sampleMatches).toBe(20);
    expect(all[0]).not.toHaveProperty("usageRate");
  });
});

describe("buildForm", () => {
  it("orders oldest → newest and keeps unknown placements out of averages", () => {
    const model = buildForm([
      { match_id: "c", state: "ready", ended_at: null, placement: 1 },
      { match_id: "b", state: "partial", ended_at: null, placement: null },
      { match_id: "a", state: "ready", ended_at: null, placement: 20 },
    ]);
    expect(model.points.map((p) => p.matchId)).toEqual(["a", "b", "c"]);
    expect(model.known).toBe(2);
    expect(model.wins).toBe(1);
    expect(model.averagePlacement).toBe(10.5);
    expect(model.top10Rate).toBe(0.5);
    expect(placementBand(null)).toBe("unknown");
    expect(placementBand(7)).toBe("top10");
  });
});

describe("buildIdentity", () => {
  it("prefers active ranked modes and never fabricates K/D from missing values", () => {
    const model = buildIdentity(
      {
        platform: "steam",
        account_id: "a",
        player_name: "p",
        season_id: "s",
        game_modes: [
          { game_mode: "squad-fpp", rounds_played: 49, wins: 12, top10s: 30, kills: 172, damage_dealt: 21474 },
          { game_mode: "duo", rounds_played: 0, wins: 0, kills: 0 },
        ],
      } as never,
      {
        platform: "steam",
        account_id: "a",
        player_name: "p",
        season_id: "s",
        game_modes: [{ game_mode: "squad", rounds_played: 30, kills: 60, deaths: 20, current_rank_point: 3100, rank_tier: "Diamond-2" }],
      } as never,
      null,
    );
    expect(model.primaryKey).toBe("ranked:squad");
    const ranked = model.modes.find((m) => m.key === "ranked:squad")!;
    expect(ranked.kd).toBe(3);
    expect(ranked.rank.label).toBe("DIAMOND II");
    const season = model.modes.find((m) => m.key === "season:squad-fpp")!;
    expect(season.kd).toBeCloseTo(172 / 37);
    expect(model.modes.find((m) => m.key === "season:duo")!.active).toBe(false);
    expect(model.modes.find((m) => m.key === "season:duo")!.kd).toBeNull();
  });
});

describe("buildAttachmentSlots", () => {
  it("groups by physical slot in scope-first order, most-used first", () => {
    const groups = buildAttachmentSlots({
      attachments: [
        { attachment_item_id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C", attachment_usage_match_count: 3, weapon_usage_match_count: 6 },
        { attachment_item_id: "Item_Attach_Weapon_Upper_DotSight_01_C", attachment_usage_match_count: 2, weapon_usage_match_count: 6 },
        { attachment_item_id: "Item_Attach_Weapon_Upper_ACOG_01_C", attachment_usage_match_count: 5, weapon_usage_match_count: 6 },
      ],
    } as never);
    expect(groups.map((g) => g.slot)).toEqual(["upper", "muzzle"]);
    expect(groups[0]!.choices[0]!.identity.id).toBe("Item_Attach_Weapon_Upper_ACOG_01_C");
  });
});

describe("buildIdentity after a season reset", () => {
  it("has no active mode when every mode has zero rounds, and the identity scene must still show Unranked art", async () => {
    const model = buildIdentity(
      { game_modes: [{ game_mode: "squad-fpp", rounds_played: 0 }] } as never,
      { game_modes: [{ game_mode: "squad-fpp", rounds_played: 0 }] } as never,
      null,
    );
    expect(model.primaryKey).toBeNull();
    expect(model.modes.some((m) => m.active)).toBe(false);
    const { resolveRank } = await import("../../src/v2/assets/registry");
    expect(resolveRank(null).insignia?.src).toBeTruthy();
  });
});
