/**
 * PUBG Insight weapon registry — pinned official render assets.
 *
 * Every entry cites the provenance manifest; the asset path serves the
 * locally materialized official pubg/api-assets render (hotlinks forbidden).
 */

export const OFFICIAL_ASSET_REVISION =
  "32b13b51128b8d8909ae5e77f3b833e01230b24d";

export function officialAssetUrl(path: string): string {
  if (!path.startsWith("/assets/")) {
    return path;
  }
  const basePath = path.split("?", 1)[0]!;
  return `${basePath}?v=${OFFICIAL_ASSET_REVISION}`;
}


export const OFFICIAL_RICH_WEAPON_REVISION = "pubg-com-2026-09-24";

const RICH_WEAPON_ASSET_PATHS: Readonly<Record<string, string>> = {
  "Item_Weapon_M16A4_C": "/assets/weapons/rich/m16a4.webp",
  "Item_Weapon_HK416_C": "/assets/weapons/rich/m416.webp",
  "Item_Weapon_M416_C": "/assets/weapons/rich/m416.webp",
  "Item_Weapon_SCAR-L_C": "/assets/weapons/rich/scar-l.webp",
  "Item_Weapon_G36C_C": "/assets/weapons/rich/g36c.webp",
  "Item_Weapon_QBZ95_C": "/assets/weapons/rich/qbz95.webp",
  "Item_Weapon_K2_C": "/assets/weapons/rich/k2.webp",
  "Item_Weapon_AUG_C": "/assets/weapons/rich/aug_a3.webp",
  "Item_Weapon_FAMASG2_C": "/assets/weapons/rich/famas_g2.webp",
  "Item_Weapon_AK47_C": "/assets/weapons/rich/akm.webp",
  "Item_Weapon_BerylM762_C": "/assets/weapons/rich/beryl_m762.webp",
  "Item_Weapon_Mk47Mutant_C": "/assets/weapons/rich/mk47_mutant.webp",
  "Item_Weapon_Groza_C": "/assets/weapons/rich/groza.webp",
  "Item_Weapon_ACE32_C": "/assets/weapons/rich/ace32.webp",
  "Item_Weapon_Mini14_C": "/assets/weapons/rich/mini14.webp",
  "Item_Weapon_Mk12_C": "/assets/weapons/rich/mk12.webp",
  "Item_Weapon_SKS_C": "/assets/weapons/rich/sks.webp",
  "Item_Weapon_FNFal_C": "/assets/weapons/rich/slr.webp",
  "Item_Weapon_Mk14_C": "/assets/weapons/rich/mk14.webp",
  "Item_Weapon_VSS_C": "/assets/weapons/rich/vss.webp",
  "Item_Weapon_Dragunov_C": "/assets/weapons/rich/dragunov.webp",
  "Item_Weapon_Thompson_C": "/assets/weapons/rich/tommy_gun.webp",
  "Item_Weapon_UMP_C": "/assets/weapons/rich/ump45.webp",
  "Item_Weapon_UZI_C": "/assets/weapons/rich/micro_uzi.webp",
  "Item_Weapon_Vector_C": "/assets/weapons/rich/vector.webp",
  "Item_Weapon_MP5K_C": "/assets/weapons/rich/mp5k.webp",
  "Item_Weapon_MP9_C": "/assets/weapons/rich/mp9.webp",
  "Item_Weapon_P90_C": "/assets/weapons/rich/p90.webp",
  "Item_Weapon_JS9_C": "/assets/weapons/rich/js9.webp",
  "Item_Weapon_Kar98k_C": "/assets/weapons/rich/kar98k.webp",
  "Item_Weapon_M24_C": "/assets/weapons/rich/m24.webp",
  "Item_Weapon_AWM_C": "/assets/weapons/rich/awm.webp",
  "Item_Weapon_Win1894_C": "/assets/weapons/rich/win94.webp",
  "Item_Weapon_L6_C": "/assets/weapons/rich/lynx_amr.webp",
  "Item_Weapon_Saiga12_C": "/assets/weapons/rich/s12k.webp",
  "Item_Weapon_Winchester_C": "/assets/weapons/rich/s1897.webp",
  "Item_Weapon_Berreta686_C": "/assets/weapons/rich/s686.webp",
  "Item_Weapon_DP12_C": "/assets/weapons/rich/dbs.webp",
  "Item_Weapon_Sawnoff_C": "/assets/weapons/rich/sawed_off.webp",
  "Item_Weapon_OriginS12_C": "/assets/weapons/rich/o12.webp",
  "Item_Weapon_G18_C": "/assets/weapons/rich/p18c.webp",
  "Item_Weapon_M9_C": "/assets/weapons/rich/p92.webp",
  "Item_Weapon_vz61Skorpion_C": "/assets/weapons/rich/skorpion.webp",
  "Item_Weapon_DesertEagle_C": "/assets/weapons/rich/deagle.webp",
  "Item_Weapon_NagantM1895_C": "/assets/weapons/rich/r1895.webp",
  "Item_Weapon_Cowbar_C": "/assets/weapons/rich/crowbar.webp",
  "Item_Weapon_Machete_C": "/assets/weapons/rich/machete.webp",
  "Item_Weapon_Pan_C": "/assets/weapons/rich/pan.webp",
  "Item_Weapon_Sickle_C": "/assets/weapons/rich/sickle.webp",
  "Item_Weapon_Pickaxe_C": "/assets/weapons/rich/pickaxe.webp",
  "Item_Weapon_FlashBang_C": "/assets/weapons/rich/stun_grenade.webp",
  "Item_Weapon_Grenade_C": "/assets/weapons/rich/frag_grenade.webp",
  "Item_Weapon_Molotov_C": "/assets/weapons/rich/molotov_cocktail.webp",
  "Item_Weapon_StickyGrenade_C": "/assets/weapons/rich/sticky_bomb.webp",
  "Item_Weapon_SmokeBomb_C": "/assets/weapons/rich/smoke_grenade.webp",
  "Item_Weapon_C4_C": "/assets/weapons/rich/c4.webp",
  "Item_Weapon_BluezoneGrenade_C": "/assets/weapons/rich/bz_grenade.webp",
  "Item_Weapon_M249_C": "/assets/weapons/rich/m249.webp",
  "Item_Weapon_MG3_C": "/assets/weapons/rich/mg3.webp",
  "Item_Weapon_RPD_C": "/assets/weapons/rich/rpd.webp",
  "Item_Weapon_M79_C": "/assets/weapons/rich/m79.webp",
  "Item_Weapon_Crossbow_C": "/assets/weapons/rich/crossbow.webp",
  "Item_Weapon_Mortar_C": "/assets/weapons/rich/mortar.webp",
  "Item_Weapon_PanzerFaust100M_C": "/assets/weapons/rich/panzerfaust.webp",
  "Item_Weapon_StunGun_C": "/assets/weapons/rich/stun_gun.webp",
};

export function richWeaponAssetById(id: string): string | undefined {
  const path = RICH_WEAPON_ASSET_PATHS[id];
  return path ? `${path}?v=${OFFICIAL_RICH_WEAPON_REVISION}` : undefined;
}

export interface WeaponIdentityEntry {
  id: string;
  displayName: string;
  assetPath?: string;
}

export const WEAPON_IDENTITY_REGISTRY = [
  {
    id: "Item_Weapon_ACE32_C",
    displayName: "ACE32",
    assetPath: "/assets/weapons/Item_Weapon_ACE32_C.png",
  },
  {
    id: "Item_Weapon_AK47_C",
    displayName: "AKM",
    assetPath: "/assets/weapons/Item_Weapon_AK47_C.png",
  },
  {
    id: "Item_Weapon_AUG_C",
    displayName: "AUG A3",
    assetPath: "/assets/weapons/Item_Weapon_AUG_C.png",
  },
  {
    id: "Item_Weapon_AWM_C",
    displayName: "AWM",
    assetPath: "/assets/weapons/Item_Weapon_AWM_C.png",
  },
  {
    id: "Item_Weapon_Apple_C",
    displayName: "Apple",
    assetPath: "/assets/weapons/Item_Weapon_Apple_C.png",
  },
  {
    id: "Item_Weapon_Berreta686_C",
    displayName: "S686",
    assetPath: "/assets/weapons/Item_Weapon_Berreta686_C.png",
  },
  {
    id: "Item_Weapon_BerylM762_C",
    displayName: "Beryl",
    assetPath: "/assets/weapons/Item_Weapon_BerylM762_C.png",
  },
  {
    id: "Item_Weapon_BluezoneGrenade_C",
    displayName: "Bluezone Grenade",
    assetPath: "/assets/weapons/Item_Weapon_BluezoneGrenade_C.png",
  },
  {
    id: "Item_Weapon_C4_C",
    displayName: "C4",
    assetPath: "/assets/weapons/Item_Weapon_C4_C.png",
  },
  {
    id: "Item_Weapon_Cowbar_C",
    displayName: "Crowbar",
    assetPath: "/assets/weapons/Item_Weapon_Cowbar_C.png",
  },
  {
    id: "Item_Weapon_Crossbow_C",
    displayName: "Crossbow",
    assetPath: "/assets/weapons/Item_Weapon_Crossbow_C.png",
  },
  {
    id: "Item_Weapon_DP12_C",
    displayName: "DBS",
    assetPath: "/assets/weapons/Item_Weapon_DP12_C.png",
  },
  {
    id: "Item_Weapon_DesertEagle_C",
    displayName: "Deagle",
    assetPath: "/assets/weapons/Item_Weapon_DesertEagle_C.png",
  },
  {
    id: "Item_Weapon_Dragunov_C",
    displayName: "Dragunov",
    assetPath: "/assets/weapons/Item_Weapon_Dragunov_C.png",
  },
  {
    id: "Item_Weapon_FNFal_C",
    displayName: "SLR",
    assetPath: "/assets/weapons/Item_Weapon_FNFal_C.png",
  },
  {
    id: "Item_Weapon_FlareGun_C",
    displayName: "Flare Gun",
    assetPath: "/assets/weapons/Item_Weapon_FlareGun_C.png",
  },
  {
    id: "Item_Weapon_FlashBang_C",
    displayName: "Flashbang",
    assetPath: "/assets/weapons/Item_Weapon_FlashBang_C.png",
  },
  {
    id: "Item_Weapon_G18_C",
    displayName: "P18C",
    assetPath: "/assets/weapons/Item_Weapon_G18_C.png",
  },
  {
    id: "Item_Weapon_Grenade_C",
    displayName: "Frag Grenade",
    assetPath: "/assets/weapons/Item_Weapon_Grenade_C.png",
  },
  {
    id: "Item_Weapon_Groza_C",
    displayName: "Groza",
    assetPath: "/assets/weapons/Item_Weapon_Groza_C.png",
  },
  {
    id: "Item_Weapon_HK416_C",
    displayName: "M416",
    assetPath: "/assets/weapons/Item_Weapon_HK416_C.png",
  },
  {
    id: "Item_Weapon_M416_C",
    displayName: "M416",
  },
  {
    id: "Item_Weapon_JS9_C",
    displayName: "JS9",
  },
  {
    id: "Item_Weapon_K2_C",
    displayName: "K2",
    assetPath: "/assets/weapons/Item_Weapon_K2_C.png",
  },
  {
    id: "Item_Weapon_Kar98k_C",
    displayName: "Kar98k",
    assetPath: "/assets/weapons/Item_Weapon_Kar98k_C.png",
  },
  {
    id: "Item_Weapon_L6_C",
    displayName: "Lynx AMR",
    assetPath: "/assets/weapons/Item_Weapon_L6_C.png",
  },
  {
    id: "Item_Weapon_M16A4_C",
    displayName: "M16A4",
    assetPath: "/assets/weapons/Item_Weapon_M16A4_C.png",
  },
  {
    id: "Item_Weapon_M249_C",
    displayName: "M249",
    assetPath: "/assets/weapons/Item_Weapon_M249_C.png",
  },
  {
    id: "Item_Weapon_M24_C",
    displayName: "M24",
    assetPath: "/assets/weapons/Item_Weapon_M24_C.png",
  },
  {
    id: "Item_Weapon_M79_C",
    displayName: "M79",
    assetPath: "/assets/weapons/Item_Weapon_M79_C.png",
  },
  {
    id: "Item_Weapon_M9_C",
    displayName: "P92",
    assetPath: "/assets/weapons/Item_Weapon_M9_C.png",
  },
  {
    id: "Item_Weapon_MG3_C",
    displayName: "MG3",
    assetPath: "/assets/weapons/Item_Weapon_MG3_C.png",
  },
  {
    id: "Item_Weapon_MP5K_C",
    displayName: "MP5K",
    assetPath: "/assets/weapons/Item_Weapon_MP5K_C.png",
  },
  {
    id: "Item_Weapon_MP9_C",
    displayName: "MP9",
    assetPath: "/assets/weapons/Item_Weapon_MP9_C.png",
  },
  {
    id: "Item_Weapon_Machete_C",
    displayName: "Machete",
    assetPath: "/assets/weapons/Item_Weapon_Machete_C.png",
  },
  {
    id: "Item_Weapon_Mini14_C",
    displayName: "Mini 14",
    assetPath: "/assets/weapons/Item_Weapon_Mini14_C.png",
  },
  {
    id: "Item_Weapon_Mk12_C",
    displayName: "Mk12",
    assetPath: "/assets/weapons/Item_Weapon_Mk12_C.png",
  },
  {
    id: "Item_Weapon_Mk14_C",
    displayName: "Mk14 EBR",
    assetPath: "/assets/weapons/Item_Weapon_Mk14_C.png",
  },
  {
    id: "Item_Weapon_Mk47Mutant_C",
    displayName: "Mk47 Mutant",
    assetPath: "/assets/weapons/Item_Weapon_Mk47Mutant_C.png",
  },
  {
    id: "Item_Weapon_Molotov_C",
    displayName: "Molotov Cocktail",
    assetPath: "/assets/weapons/Item_Weapon_Molotov_C.png",
  },
  {
    id: "Item_Weapon_NagantM1895_C",
    displayName: "R1895",
    assetPath: "/assets/weapons/Item_Weapon_NagantM1895_C.png",
  },
  {
    id: "Item_Weapon_OriginS12_C",
    displayName: "O12",
    assetPath: "/assets/weapons/Item_Weapon_OriginS12_C.png",
  },
  {
    id: "Item_Weapon_P90_C",
    displayName: "P90",
    assetPath: "/assets/weapons/Item_Weapon_P90_C.png",
  },
  {
    id: "Item_Weapon_Pan_C",
    displayName: "Pan",
    assetPath: "/assets/weapons/Item_Weapon_Pan_C.png",
  },
  {
    id: "Item_Weapon_PanzerFaust100M_C",
    displayName: "Panzerfaust",
    assetPath: "/assets/weapons/Item_Weapon_PanzerFaust100M_C.png",
  },
  {
    id: "Item_Weapon_QBZ95_C",
    displayName: "QBZ95",
    assetPath: "/assets/weapons/Item_Weapon_QBZ95_C.png",
  },
  {
    id: "Item_Weapon_Rock_C",
    displayName: "Rock",
    assetPath: "/assets/weapons/Item_Weapon_Rock_C.png",
  },
  {
    id: "Item_Weapon_SCAR-L_C",
    displayName: "SCAR-L",
    assetPath: "/assets/weapons/Item_Weapon_SCAR-L_C.png",
  },
  {
    id: "Item_Weapon_SKS_C",
    displayName: "SKS",
    assetPath: "/assets/weapons/Item_Weapon_SKS_C.png",
  },
  {
    id: "Item_Weapon_Saiga12_C",
    displayName: "S12K",
    assetPath: "/assets/weapons/Item_Weapon_Saiga12_C.png",
  },
  {
    id: "Item_Weapon_Sawnoff_C",
    displayName: "Sawed-off",
    assetPath: "/assets/weapons/Item_Weapon_Sawnoff_C.png",
  },
  {
    id: "Item_Weapon_Sickle_C",
    displayName: "Sickle",
    assetPath: "/assets/weapons/Item_Weapon_Sickle_C.png",
  },
  {
    id: "Item_Weapon_SmokeBomb_C",
    displayName: "Smoke Grenade",
    assetPath: "/assets/weapons/Item_Weapon_SmokeBomb_C.png",
  },
  {
    id: "Item_Weapon_StickyGrenade_C",
    displayName: "Sticky Bomb",
    assetPath: "/assets/weapons/Item_Weapon_StickyGrenade_C.png",
  },
  {
    id: "Item_Weapon_StunGun_C",
    displayName: "Stun Gun",
  },
  {
    id: "Item_Weapon_Thompson_C",
    displayName: "Tommy Gun",
    assetPath: "/assets/weapons/Item_Weapon_Thompson_C.png",
  },
  {
    id: "Item_Weapon_UMP_C",
    displayName: "UMP9",
    assetPath: "/assets/weapons/Item_Weapon_UMP_C.png",
  },
  {
    id: "Item_Weapon_UZI_C",
    displayName: "Micro Uzi",
    assetPath: "/assets/weapons/Item_Weapon_UZI_C.png",
  },
  {
    id: "Item_Weapon_VSS_C",
    displayName: "VSS",
    assetPath: "/assets/weapons/Item_Weapon_VSS_C.png",
  },
  {
    id: "Item_Weapon_Vector_C",
    displayName: "Vector",
    assetPath: "/assets/weapons/Item_Weapon_Vector_C.png",
  },
  {
    id: "Item_Weapon_Win1894_C",
    displayName: "Win94",
    assetPath: "/assets/weapons/Item_Weapon_Win1894_C.png",
  },
  {
    id: "Item_Weapon_Winchester_C",
    displayName: "S1897",
    assetPath: "/assets/weapons/Item_Weapon_Winchester_C.png",
  },
  {
    id: "Item_Weapon_vz61Skorpion_C",
    displayName: "Skorpion",
    assetPath: "/assets/weapons/Item_Weapon_vz61Skorpion_C.png",
  },
  {
    id: "Item_Weapon_G36C_C",
    displayName: "G36C",
  },
  {
    id: "Item_Weapon_FAMASG2_C",
    displayName: "FAMAS",
  },
  {
    id: "Item_Weapon_Pickaxe_C",
    displayName: "Pickaxe",
  },
  {
    id: "Item_Weapon_RPD_C",
    displayName: "RPD",
  },
  {
    id: "Item_Weapon_Mortar_C",
    displayName: "Mortar",
  },
] as const satisfies readonly WeaponIdentityEntry[];

export function weaponIdentityById(id: string): WeaponIdentityEntry | undefined {
  const weapon = WEAPON_IDENTITY_REGISTRY.find((entry) => entry.id === id);
  if (!weapon) {
    return undefined;
  }
  return "assetPath" in weapon && weapon.assetPath
    ? { ...weapon, assetPath: officialAssetUrl(weapon.assetPath) }
    : { ...weapon };
}

export function weaponAssetById(id: string): string | undefined {
  return weaponIdentityById(id)?.assetPath;
}

export interface WeaponRegistryEntry {
  id: string;
  displayName: string;
  weaponClass: string;
  assetPath: string;
}

export const WEAPON_REGISTRY = [
  {
    id: "Item_Weapon_HK416_C",
    displayName: "M416",
    weaponClass: "AR",
    assetPath: "/assets/weapons/Item_Weapon_HK416_C.png",
  },
  {
    id: "Item_Weapon_SCAR-L_C",
    displayName: "SCAR-L",
    weaponClass: "AR",
    assetPath: "/assets/weapons/Item_Weapon_SCAR-L_C.png",
  },
  {
    id: "Item_Weapon_AWM_C",
    displayName: "AWM",
    weaponClass: "SR",
    assetPath: "/assets/weapons/Item_Weapon_AWM_C.png",
  },
  {
    id: "Item_Weapon_ACE32_C",
    displayName: "ACE32",
    weaponClass: "AR",
    assetPath: "/assets/weapons/Item_Weapon_ACE32_C.png",
  },
  {
    id: "Item_Weapon_Apple_C",
    displayName: "Apple",
    weaponClass: "Throwable",
    assetPath: "/assets/weapons/Item_Weapon_Apple_C.png",
  },
  {
    id: "Item_Weapon_Grenade_C",
    displayName: "Frag Grenade",
    weaponClass: "Throwable",
    assetPath: "/assets/weapons/Item_Weapon_Grenade_C.png",
  },
  {
    id: "Item_Weapon_M24_C",
    displayName: "M24",
    weaponClass: "SR",
    assetPath: "/assets/weapons/Item_Weapon_M24_C.png",
  },
  {
    id: "Item_Weapon_M79_C",
    displayName: "M79",
    weaponClass: "Handgun",
    assetPath: "/assets/weapons/Item_Weapon_M79_C.png",
  },
  {
    id: "Item_Weapon_MP5K_C",
    displayName: "MP5K",
    weaponClass: "SMG",
    assetPath: "/assets/weapons/Item_Weapon_MP5K_C.png",
  },
  {
    id: "Item_Weapon_Mini14_C",
    displayName: "Mini 14",
    weaponClass: "DMR",
    assetPath: "/assets/weapons/Item_Weapon_Mini14_C.png",
  },
  {
    id: "Item_Weapon_Mk12_C",
    displayName: "Mk12",
    weaponClass: "DMR",
    assetPath: "/assets/weapons/Item_Weapon_Mk12_C.png",
  },
  {
    id: "Item_Weapon_SKS_C",
    displayName: "SKS",
    weaponClass: "DMR",
    assetPath: "/assets/weapons/Item_Weapon_SKS_C.png",
  },
  {
    id: "Item_Weapon_SmokeBomb_C",
    displayName: "Smoke Grenade",
    weaponClass: "Throwable",
    assetPath: "/assets/weapons/Item_Weapon_SmokeBomb_C.png",
  },
] as const satisfies readonly WeaponRegistryEntry[];

export function weaponById(id: string): WeaponRegistryEntry | undefined {
  const weapon = WEAPON_REGISTRY.find((entry) => entry.id === id);
  return weapon
    ? { ...weapon, assetPath: officialAssetUrl(weapon.assetPath) }
    : undefined;
}

export interface AttachmentRegistryEntry {
  id: string;
  displayName: string;
  slot: string;
  assetPath?: string;
}

export const ATTACHMENT_REGISTRY = [
  {
    id: "Item_Attach_Weapon_Lower_Foregrip_C",
    displayName: "Vertical Foregrip",
    slot: "하단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Lower_Foregrip_C.png",
  },
  {
    id: "Item_Attach_Weapon_Lower_HalfGrip_C",
    displayName: "Half Grip",
    slot: "하단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Lower_HalfGrip_C.png",
  },
  {
    id: "Item_Attach_Weapon_Lower_LaserPointer_C",
    displayName: "Laser Sight",
    slot: "하단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Lower_LaserPointer_C.png",
  },
  {
    id: "Item_Attach_Weapon_Lower_LightweightForeGrip_C",
    displayName: "Light Grip",
    slot: "하단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Lower_LightweightForeGrip_C.png",
  },
  {
    id: "Item_Attach_Weapon_Lower_ThumbGrip_C",
    displayName: "Thumb Grip",
    slot: "하단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Lower_ThumbGrip_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Large_C",
    displayName: "Extended QuickDraw Mag (AR, DMR, M249, S12K)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Large_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Medium_C",
    displayName: "Extended QuickDraw Mag (Handgun, SMG)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Medium_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_ExtendedQuickDraw_SniperRifle_C",
    displayName: "Extended QuickDraw Mag (DMR, SR)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_ExtendedQuickDraw_SniperRifle_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_Extended_Large_C",
    displayName: "Extended Mag (AR, DMR, M249, S12K)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_Extended_Large_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_Extended_Medium_C",
    displayName: "Extended Mag (Handgun, SMG)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_Extended_Medium_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_Extended_SniperRifle_C",
    displayName: "Extended Mag (DMR, SR)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_Extended_SniperRifle_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_QuickDraw_Large_C",
    displayName: "QuickDraw Mag (AR, DMR, M249, S12K)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_QuickDraw_Large_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_QuickDraw_Medium_C",
    displayName: "Quickdraw Mag (Handgun, SMG)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_QuickDraw_Medium_C.png",
  },
  {
    id: "Item_Attach_Weapon_Magazine_QuickDraw_SniperRifle_C",
    displayName: "Quickdraw Mag (DMR, SR)",
    slot: "탄창",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Magazine_QuickDraw_SniperRifle_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Choke_C",
    displayName: "Choke",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Choke_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
    displayName: "Compensator (AR, DMR, S12K)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Compensator_Large_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Compensator_Medium_C",
    displayName: "Compensator (Handgun, SMG)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Compensator_Medium_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Compensator_SniperRifle_C",
    displayName: "Compensator (DMR, SR)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Compensator_SniperRifle_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Duckbill_C",
    displayName: "Duckbill",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Duckbill_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_FlashHider_Large_C",
    displayName: "Flash Hider (AR, DMR, S12K)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_FlashHider_Large_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_FlashHider_Medium_C",
    displayName: "Flash Hider (Handgun, SMG)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_FlashHider_Medium_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_FlashHider_SniperRifle_C",
    displayName: "Flash Hider (DMR, SR)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_FlashHider_SniperRifle_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Suppressor_Large_C",
    displayName: "Supressor (AR, DMR, S12K)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Suppressor_Large_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Suppressor_Medium_C",
    displayName: "Supressor (Handgun, SMG)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Suppressor_Medium_C.png",
  },
  {
    id: "Item_Attach_Weapon_Muzzle_Suppressor_SniperRifle_C",
    displayName: "Supressor (DMR, SR)",
    slot: "총구",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Muzzle_Suppressor_SniperRifle_C.png",
  },
  {
    id: "Item_Attach_Weapon_Stock_AR_Composite_C",
    displayName: "Tactical Stock",
    slot: "개머리판",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Stock_AR_Composite_C.png",
  },
  {
    id: "Item_Attach_Weapon_Stock_AR_HeavyStock_C",
    displayName: "Heavy Stock",
    slot: "개머리판",
  },
  {
    id: "Item_Attach_Weapon_Stock_SniperRifle_BulletLoops_C",
    displayName: "Sniper Rifle Bullet Loops",
    slot: "개머리판",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Stock_SniperRifle_BulletLoops_C.png",
  },
  {
    id: "Item_Attach_Weapon_Stock_SniperRifle_CheekPad_C",
    displayName: "Sniper Rifle Cheek Pad",
    slot: "개머리판",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Stock_SniperRifle_CheekPad_C.png",
  },
  {
    id: "Item_Attach_Weapon_Stock_UZI_C",
    displayName: "Uzi Stock",
    slot: "개머리판",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Stock_UZI_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_ACOG_01_C",
    displayName: "4x ACOG Scope",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_ACOG_01_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_Aimpoint_C",
    displayName: "2x Aimpoint Scope",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_Aimpoint_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_CQBSS_C",
    displayName: "8x CQBSS Scope",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_CQBSS_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_DotSight_01_C",
    displayName: "Red Dot Sight",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_DotSight_01_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_Holosight_C",
    displayName: "Holographic Sight",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_Holosight_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_PM2_01_C",
    displayName: "15x PM II Scope",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_PM2_01_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_Scope3x_C",
    displayName: "3x Scope",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_Scope3x_C.png",
  },
  {
    id: "Item_Attach_Weapon_Upper_Scope6x_C",
    displayName: "6x Scope",
    slot: "상단",
    assetPath: "/assets/attachments/Item_Attach_Weapon_Upper_Scope6x_C.png",
  },
] as const satisfies readonly AttachmentRegistryEntry[];

export function attachmentById(id: string): AttachmentRegistryEntry | undefined {
  const attachment = ATTACHMENT_REGISTRY.find((entry) => entry.id === id);
  if (!attachment) {
    return undefined;
  }
  return "assetPath" in attachment && attachment.assetPath
    ? { ...attachment, assetPath: officialAssetUrl(attachment.assetPath) }
    : { ...attachment };
}

