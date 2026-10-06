import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  OFFICIAL_RICH_WEAPON_REVISION,
  richWeaponAssetById,
  weaponIdentityById,
} from "../../src/ui/compositions/weaponRegistry";

const WEB_ROOT = join(__dirname, "..", "..");

const CURRENT_OFFICIAL_RICH_WEAPONS = {
  Item_Weapon_M16A4_C: "m16a4",
  Item_Weapon_HK416_C: "m416",
  "Item_Weapon_SCAR-L_C": "scar-l",
  Item_Weapon_G36C_C: "g36c",
  Item_Weapon_QBZ95_C: "qbz95",
  Item_Weapon_K2_C: "k2",
  Item_Weapon_AUG_C: "aug_a3",
  Item_Weapon_FAMASG2_C: "famas_g2",
  Item_Weapon_AK47_C: "akm",
  Item_Weapon_BerylM762_C: "beryl_m762",
  Item_Weapon_Mk47Mutant_C: "mk47_mutant",
  Item_Weapon_Groza_C: "groza",
  Item_Weapon_ACE32_C: "ace32",

  Item_Weapon_Mini14_C: "mini14",
  Item_Weapon_Mk12_C: "mk12",
  Item_Weapon_SKS_C: "sks",
  Item_Weapon_FNFal_C: "slr",
  Item_Weapon_Mk14_C: "mk14",
  Item_Weapon_VSS_C: "vss",
  Item_Weapon_Dragunov_C: "dragunov",

  Item_Weapon_Thompson_C: "tommy_gun",
  Item_Weapon_UMP_C: "ump45",
  Item_Weapon_UZI_C: "micro_uzi",
  Item_Weapon_Vector_C: "vector",
  Item_Weapon_MP5K_C: "mp5k",
  Item_Weapon_MP9_C: "mp9",
  Item_Weapon_P90_C: "p90",
  Item_Weapon_JS9_C: "js9",

  Item_Weapon_Kar98k_C: "kar98k",
  Item_Weapon_M24_C: "m24",
  Item_Weapon_AWM_C: "awm",
  Item_Weapon_Win1894_C: "win94",
  Item_Weapon_L6_C: "lynx_amr",

  Item_Weapon_Saiga12_C: "s12k",
  Item_Weapon_Winchester_C: "s1897",
  Item_Weapon_Berreta686_C: "s686",
  Item_Weapon_DP12_C: "dbs",
  Item_Weapon_Sawnoff_C: "sawed_off",
  Item_Weapon_OriginS12_C: "o12",

  Item_Weapon_G18_C: "p18c",
  Item_Weapon_M9_C: "p92",
  Item_Weapon_vz61Skorpion_C: "skorpion",
  Item_Weapon_DesertEagle_C: "deagle",
  Item_Weapon_NagantM1895_C: "r1895",

  Item_Weapon_Cowbar_C: "crowbar",
  Item_Weapon_Machete_C: "machete",
  Item_Weapon_Pan_C: "pan",
  Item_Weapon_Sickle_C: "sickle",
  Item_Weapon_Pickaxe_C: "pickaxe",

  Item_Weapon_FlashBang_C: "stun_grenade",
  Item_Weapon_Grenade_C: "frag_grenade",
  Item_Weapon_Molotov_C: "molotov_cocktail",
  Item_Weapon_StickyGrenade_C: "sticky_bomb",
  Item_Weapon_SmokeBomb_C: "smoke_grenade",
  Item_Weapon_C4_C: "c4",
  Item_Weapon_BluezoneGrenade_C: "bz_grenade",

  Item_Weapon_M249_C: "m249",
  Item_Weapon_MG3_C: "mg3",
  Item_Weapon_RPD_C: "rpd",
  Item_Weapon_M79_C: "m79",
  Item_Weapon_Crossbow_C: "crossbow",
  Item_Weapon_Mortar_C: "mortar",
  Item_Weapon_PanzerFaust100M_C: "panzerfaust",
  Item_Weapon_StunGun_C: "stun_gun",
} as const;

describe("P20 current official rich weapon coverage", () => {
  it("has a human identity and local current-official render for every catalog item", () => {
    for (const [id, slug] of Object.entries(CURRENT_OFFICIAL_RICH_WEAPONS)) {
      expect(weaponIdentityById(id), id).toBeDefined();

      const expectedPath =
        `/assets/weapons/rich/${slug}.webp?v=${OFFICIAL_RICH_WEAPON_REVISION}`;
      expect(richWeaponAssetById(id), id).toBe(expectedPath);
      expect(
        existsSync(join(WEB_ROOT, "public", "assets", "weapons", "rich", `${slug}.webp`)),
        id
      ).toBe(true);
    }
  });
});
