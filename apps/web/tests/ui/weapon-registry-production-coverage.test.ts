import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  OFFICIAL_ASSET_REVISION,
  attachmentById,
  weaponAssetById,
  weaponById,
  weaponIdentityById,
} from "../../src/ui/compositions/weaponRegistry";

const WEB_ROOT = join(__dirname, "..", "..");
const VERSION_SUFFIX = `?v=${OFFICIAL_ASSET_REVISION}`;

function localAssetPath(assetUrl: string): string {
  return assetUrl.split("?")[0]!;
}

const PRODUCTION_VISUAL_ITEMS = [
  ["Item_Weapon_ACE32_C", "ACE32"],
  ["Item_Weapon_Apple_C", "Apple"],
  ["Item_Weapon_Grenade_C", "Frag Grenade"],
  ["Item_Weapon_M24_C", "M24"],
  ["Item_Weapon_M79_C", "M79"],
  ["Item_Weapon_MP5K_C", "MP5K"],
  ["Item_Weapon_Mini14_C", "Mini 14"],
  ["Item_Weapon_Mk12_C", "Mk12"],
  ["Item_Weapon_SKS_C", "SKS"],
  ["Item_Weapon_SmokeBomb_C", "Smoke Grenade"],
] as const;

const PRODUCTION_OFFICIAL_WEAPON_IDENTITIES = [
  ["Item_Weapon_ACE32_C", "ACE32"],
  ["Item_Weapon_AK47_C", "AKM"],
  ["Item_Weapon_AUG_C", "AUG A3"],
  ["Item_Weapon_AWM_C", "AWM"],
  ["Item_Weapon_Apple_C", "Apple"],
  ["Item_Weapon_Berreta686_C", "S686"],
  ["Item_Weapon_BerylM762_C", "Beryl"],
  ["Item_Weapon_BluezoneGrenade_C", "Bluezone Grenade"],
  ["Item_Weapon_C4_C", "C4"],
  ["Item_Weapon_Cowbar_C", "Crowbar"],
  ["Item_Weapon_Crossbow_C", "Crossbow"],
  ["Item_Weapon_DP12_C", "DBS"],
  ["Item_Weapon_DesertEagle_C", "Deagle"],
  ["Item_Weapon_Dragunov_C", "Dragunov"],
  ["Item_Weapon_FNFal_C", "SLR"],
  ["Item_Weapon_FlareGun_C", "Flare Gun"],
  ["Item_Weapon_FlashBang_C", "Flashbang"],
  ["Item_Weapon_G18_C", "P18C"],
  ["Item_Weapon_Grenade_C", "Frag Grenade"],
  ["Item_Weapon_Groza_C", "Groza"],
  ["Item_Weapon_HK416_C", "M416"],
  ["Item_Weapon_JS9_C", "JS9"],
  ["Item_Weapon_K2_C", "K2"],
  ["Item_Weapon_Kar98k_C", "Kar98k"],
  ["Item_Weapon_L6_C", "Lynx AMR"],
  ["Item_Weapon_M16A4_C", "M16A4"],
  ["Item_Weapon_M249_C", "M249"],
  ["Item_Weapon_M24_C", "M24"],
  ["Item_Weapon_M79_C", "M79"],
  ["Item_Weapon_M9_C", "P92"],
  ["Item_Weapon_MG3_C", "MG3"],
  ["Item_Weapon_MP5K_C", "MP5K"],
  ["Item_Weapon_MP9_C", "MP9"],
  ["Item_Weapon_Machete_C", "Machete"],
  ["Item_Weapon_Mini14_C", "Mini 14"],
  ["Item_Weapon_Mk12_C", "Mk12"],
  ["Item_Weapon_Mk14_C", "Mk14 EBR"],
  ["Item_Weapon_Mk47Mutant_C", "Mk47 Mutant"],
  ["Item_Weapon_Molotov_C", "Molotov Cocktail"],
  ["Item_Weapon_NagantM1895_C", "R1895"],
  ["Item_Weapon_OriginS12_C", "O12"],
  ["Item_Weapon_P90_C", "P90"],
  ["Item_Weapon_Pan_C", "Pan"],
  ["Item_Weapon_PanzerFaust100M_C", "Panzerfaust"],
  ["Item_Weapon_QBZ95_C", "QBZ95"],
  ["Item_Weapon_Rock_C", "Rock"],
  ["Item_Weapon_SCAR-L_C", "SCAR-L"],
  ["Item_Weapon_SKS_C", "SKS"],
  ["Item_Weapon_Saiga12_C", "S12K"],
  ["Item_Weapon_Sawnoff_C", "Sawed-off"],
  ["Item_Weapon_Sickle_C", "Sickle"],
  ["Item_Weapon_SmokeBomb_C", "Smoke Grenade"],
  ["Item_Weapon_StickyGrenade_C", "Sticky Bomb"],
  ["Item_Weapon_StunGun_C", "Stun Gun"],
  ["Item_Weapon_Thompson_C", "Tommy Gun"],
  ["Item_Weapon_UMP_C", "UMP9"],
  ["Item_Weapon_UZI_C", "Micro Uzi"],
  ["Item_Weapon_VSS_C", "VSS"],
  ["Item_Weapon_Vector_C", "Vector"],
  ["Item_Weapon_Win1894_C", "Win94"],
  ["Item_Weapon_Winchester_C", "S1897"],
  ["Item_Weapon_vz61Skorpion_C", "Skorpion"],
] as const;

const PRODUCTION_DICTIONARY_UNKNOWN_WEAPONS = [
  "Item_Weapon_CoverStructDropHandFlare_C",
  "Item_Weapon_Juju_C",
  "Item_Weapon_Julies_Kar98k_C",
  "Item_Weapon_PackageFlare_C",
  "Item_Weapon_PackageFlare_nonDest_C",
  "Item_Weapon_Ziplinegun_C",
] as const;

const PRODUCTION_OFFICIAL_ATTACHMENTS = [
  ["Item_Attach_Weapon_Lower_Foregrip_C", "Vertical Foregrip"],
  ["Item_Attach_Weapon_Lower_HalfGrip_C", "Half Grip"],
  ["Item_Attach_Weapon_Lower_LaserPointer_C", "Laser Sight"],
  ["Item_Attach_Weapon_Lower_LightweightForeGrip_C", "Light Grip"],
  ["Item_Attach_Weapon_Lower_ThumbGrip_C", "Thumb Grip"],
  ["Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Large_C", "Extended QuickDraw Mag (AR, DMR, M249, S12K)"],
  ["Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Medium_C", "Extended QuickDraw Mag (Handgun, SMG)"],
  ["Item_Attach_Weapon_Magazine_ExtendedQuickDraw_SniperRifle_C", "Extended QuickDraw Mag (DMR, SR)"],
  ["Item_Attach_Weapon_Magazine_Extended_Large_C", "Extended Mag (AR, DMR, M249, S12K)"],
  ["Item_Attach_Weapon_Magazine_Extended_Medium_C", "Extended Mag (Handgun, SMG)"],
  ["Item_Attach_Weapon_Magazine_Extended_SniperRifle_C", "Extended Mag (DMR, SR)"],
  ["Item_Attach_Weapon_Magazine_QuickDraw_Large_C", "QuickDraw Mag (AR, DMR, M249, S12K)"],
  ["Item_Attach_Weapon_Magazine_QuickDraw_Medium_C", "Quickdraw Mag (Handgun, SMG)"],
  ["Item_Attach_Weapon_Magazine_QuickDraw_SniperRifle_C", "Quickdraw Mag (DMR, SR)"],
  ["Item_Attach_Weapon_Muzzle_Choke_C", "Choke"],
  ["Item_Attach_Weapon_Muzzle_Compensator_Large_C", "Compensator (AR, DMR, S12K)"],
  ["Item_Attach_Weapon_Muzzle_Compensator_Medium_C", "Compensator (Handgun, SMG)"],
  ["Item_Attach_Weapon_Muzzle_Compensator_SniperRifle_C", "Compensator (DMR, SR)"],
  ["Item_Attach_Weapon_Muzzle_Duckbill_C", "Duckbill"],
  ["Item_Attach_Weapon_Muzzle_FlashHider_Large_C", "Flash Hider (AR, DMR, S12K)"],
  ["Item_Attach_Weapon_Muzzle_FlashHider_Medium_C", "Flash Hider (Handgun, SMG)"],
  ["Item_Attach_Weapon_Muzzle_FlashHider_SniperRifle_C", "Flash Hider (DMR, SR)"],
  ["Item_Attach_Weapon_Muzzle_Suppressor_Large_C", "Supressor (AR, DMR, S12K)"],
  ["Item_Attach_Weapon_Muzzle_Suppressor_Medium_C", "Supressor (Handgun, SMG)"],
  ["Item_Attach_Weapon_Muzzle_Suppressor_SniperRifle_C", "Supressor (DMR, SR)"],
  ["Item_Attach_Weapon_Stock_AR_Composite_C", "Tactical Stock"],
  ["Item_Attach_Weapon_Stock_AR_HeavyStock_C", "Heavy Stock"],
  ["Item_Attach_Weapon_Stock_SniperRifle_BulletLoops_C", "Sniper Rifle Bullet Loops"],
  ["Item_Attach_Weapon_Stock_SniperRifle_CheekPad_C", "Sniper Rifle Cheek Pad"],
  ["Item_Attach_Weapon_Stock_UZI_C", "Uzi Stock"],
  ["Item_Attach_Weapon_Upper_ACOG_01_C", "4x ACOG Scope"],
  ["Item_Attach_Weapon_Upper_Aimpoint_C", "2x Aimpoint Scope"],
  ["Item_Attach_Weapon_Upper_CQBSS_C", "8x CQBSS Scope"],
  ["Item_Attach_Weapon_Upper_DotSight_01_C", "Red Dot Sight"],
  ["Item_Attach_Weapon_Upper_Holosight_C", "Holographic Sight"],
  ["Item_Attach_Weapon_Upper_PM2_01_C", "15x PM II Scope"],
  ["Item_Attach_Weapon_Upper_Scope3x_C", "3x Scope"],
  ["Item_Attach_Weapon_Upper_Scope6x_C", "6x Scope"],
] as const;

describe("production official item presentation coverage", () => {
  it("maps production-observed official PUBG item IDs to human-readable names and local official assets", () => {
    for (const [id, displayName] of PRODUCTION_VISUAL_ITEMS) {
      const entry = weaponById(id);
      expect(entry, id).toBeDefined();
      expect(entry?.displayName).toBe(displayName);
      expect(entry?.assetPath).toMatch(/^\/assets\/weapons\/Item_Weapon_.+\.png\?v=[0-9a-f]{40}$/);
      expect(entry?.assetPath?.endsWith(VERSION_SUFFIX)).toBe(true);
      expect(existsSync(join(WEB_ROOT, "public", localAssetPath(entry!.assetPath)))).toBe(true);
    }
  });



  it("maps all 62 production-observed dictionary-known weapon IDs to official identities and preserves no-asset cases without fabricating imagery", () => {
    for (const [id, displayName] of PRODUCTION_OFFICIAL_WEAPON_IDENTITIES) {
      const entry = weaponIdentityById(id);
      expect(entry, id).toBeDefined();
      expect(entry?.displayName).toBe(displayName);

      if (id === "Item_Weapon_JS9_C" || id === "Item_Weapon_StunGun_C") {
        expect(entry?.assetPath).toBeUndefined();
        continue;
      }

      expect(entry?.assetPath).toMatch(/^\/assets\/weapons\/Item_Weapon_.+\.png\?v=[0-9a-f]{40}$/);
      expect(entry?.assetPath?.endsWith(VERSION_SUFFIX)).toBe(true);
      expect(
        existsSync(join(WEB_ROOT, "public", localAssetPath(entry!.assetPath!)))
      ).toBe(true);
    }
  });

  it("maps every production-observed dictionary-known attachment to its official name and uses official assets when upstream provides them", () => {
    for (const [id, displayName] of PRODUCTION_OFFICIAL_ATTACHMENTS) {
      const entry = attachmentById(id);
      expect(entry, id).toBeDefined();
      expect(entry?.displayName).toBe(displayName);

      if (id === "Item_Attach_Weapon_Stock_AR_HeavyStock_C") {
        expect(entry?.assetPath).toBeUndefined();
        continue;
      }

      expect(entry?.assetPath).toMatch(/^\/assets\/attachments\/Item_Attach_.+\.png\?v=[0-9a-f]{40}$/);
      expect(entry?.assetPath?.endsWith(VERSION_SUFFIX)).toBe(true);
      expect(
        existsSync(join(WEB_ROOT, "public", localAssetPath(entry!.assetPath!)))
      ).toBe(true);
    }
  });

  it("uses the exact pinned upstream revision for versioned official asset URLs", () => {
    expect(OFFICIAL_ASSET_REVISION).toBe(
      "32b13b51128b8d8909ae5e77f3b833e01230b24d"
    );
    expect(weaponAssetById("Item_Weapon_HK416_C")).toBe(
      `/assets/weapons/Item_Weapon_HK416_C.png?v=${OFFICIAL_ASSET_REVISION}`
    );
  });

  it("keeps only still-unverified production-observed values on the unknown fallback", () => {
    for (const id of PRODUCTION_DICTIONARY_UNKNOWN_WEAPONS) {
      expect(weaponIdentityById(id), id).toBeUndefined();
      expect(weaponById(id), id).toBeUndefined();
    }
  });
});
