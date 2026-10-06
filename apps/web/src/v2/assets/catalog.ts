/**
 * Official pubg.com game-info catalog (Korean locale) — tools/import_pubg_catalog.mjs.
 * Source of truth for Korean display names and for attachment images that are
 * newer than pubg/api-assets (제동기, 틸티드 그립, 하이브리드 스코프 …).
 */
import catalog from "@/v2/assets/catalog.generated.json";

type CatalogAttachment = { name: string; local_path?: string };
const ATTACHMENTS = catalog.attachments as Record<string, CatalogAttachment>;
const WEAPONS = catalog.weapons as Record<string, { name: string }>;

/** Catalog add-on slug → telemetry attachment id(s). Verified against the catalog's Korean compatibility labels. */
const ADDON_TO_TELEMETRY: Readonly<Record<string, readonly string[]>> = {
  "sights-red": ["Item_Attach_Weapon_Upper_DotSight_01_C"],
  "sights-holosight": ["Item_Attach_Weapon_Upper_Holosight_C"],
  "sights-hybrid_scope": ["Item_Attach_Weapon_Upper_DualOptic_4x1x_C"],
  "sights-aimpoint2X": ["Item_Attach_Weapon_Upper_Aimpoint_C"],
  "sights-aimpoint3X": ["Item_Attach_Weapon_Upper_Scope3x_C"],
  "sights-aimpoint4X": ["Item_Attach_Weapon_Upper_ACOG_01_C"],
  "sights-aimpoint6X": ["Item_Attach_Weapon_Upper_Scope6x_C"],
  "sights-aimpoint8X": ["Item_Attach_Weapon_Upper_CQBSS_C"],
  "sights-aimpoint15X": ["Item_Attach_Weapon_Upper_PM2_01_C"],
  "magazines-quickdraw_large": ["Item_Attach_Weapon_Magazine_QuickDraw_Large_C"],
  "magazines-extended_large": ["Item_Attach_Weapon_Magazine_Extended_Large_C"],
  "magazines-extended_quickdraw_large": ["Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Large_C"],
  // catalog "small" is visually a handgun magazine. We rely on api-assets for the SMG (Medium) magazine images instead.
  "magazines-extended_sniperrifle": ["Item_Attach_Weapon_Magazine_Extended_SniperRifle_C"],
  "magazines-extended_quickdraw_sniperrifle": ["Item_Attach_Weapon_Magazine_ExtendedQuickDraw_SniperRifle_C"],
  "muzzle-suppressor_large": ["Item_Attach_Weapon_Muzzle_Suppressor_Large_C"],
  "muzzle-compensator_large": ["Item_Attach_Weapon_Muzzle_Compensator_Large_C"],
  "muzzle-flashhider_large": ["Item_Attach_Weapon_Muzzle_FlashHider_Large_C"],
  "muzzle-brake_large": ["Item_Attach_Weapon_Muzzle_AR_MuzzleBrake_C"],
  "muzzle-suppressor_small": ["Item_Attach_Weapon_Muzzle_Suppressor_Medium_C"],
  "muzzle-suppressor_medium": ["Item_Attach_Weapon_Muzzle_Suppressor_SniperRifle_C"],
  "muzzle-compensator_medium": ["Item_Attach_Weapon_Muzzle_Compensator_Medium_C"],
  "muzzle-flashhider_medium": ["Item_Attach_Weapon_Muzzle_FlashHider_Medium_C"],
  "muzzle-compensator_sniperrifle": ["Item_Attach_Weapon_Muzzle_Compensator_SniperRifle_C"],
  "muzzle-flashhider_sniperrifle": ["Item_Attach_Weapon_Muzzle_FlashHider_SniperRifle_C"],
  "muzzle-choke": ["Item_Attach_Weapon_Muzzle_Choke_C"],
  "muzzle-duckbill": ["Item_Attach_Weapon_Muzzle_Duckbill_C"],
  rail_laser_sight: ["Item_Attach_Weapon_Lower_LaserPointer_C"],
  "rail-fore_grip": ["Item_Attach_Weapon_Lower_Foregrip_C"],
  "rail-half_grip": ["Item_Attach_Weapon_Lower_HalfGrip_C"],
  "rail-light_grip": ["Item_Attach_Weapon_Lower_LightweightForeGrip_C"],
  "rail-tilted_grip": ["Item_Attach_Weapon_Lower_TiltedGrip_C"],
  "rail-thumb_grip": ["Item_Attach_Weapon_Lower_ThumbGrip_C"],
  "rail-fore_grip_crossbow": ["Item_Attach_Weapon_Lower_QuickDraw_Large_Crossbow_C"],
  "buttstock-composite": ["Item_Attach_Weapon_Stock_AR_Composite_C"],
  "buttstock-heavy": ["Item_Attach_Weapon_Stock_AR_HeavyStock_C"],
  "buttstock-sniperrifle_cheekpad": ["Item_Attach_Weapon_Stock_SniperRifle_CheekPad_C"],
  "buttstock-uzi": ["Item_Attach_Weapon_Stock_UZI_C"],
  "buttstock-sniperrifle_bulletloops": ["Item_Attach_Weapon_Stock_SniperRifle_BulletLoops_C"],
  "buttstock-shotgun_bulletloops": ["Item_Attach_Weapon_Stock_Shotgun_BulletLoops_C"],
};

/** Payload-order parsing gives two wrong labels; corrected from the catalog page itself. */
const NAME_FIXES: Readonly<Record<string, string>> = {
  "muzzle-suppressor_large": "소음기(AR, DMR, O12, S12K)",
  "muzzle-suppressor_medium": "소음기(DMR, SR)",
};

export interface CatalogAttachmentEntry {
  name: string;
  src?: string;
}

const BY_TELEMETRY: Record<string, CatalogAttachmentEntry> = {};
for (const [slug, ids] of Object.entries(ADDON_TO_TELEMETRY)) {
  const entry = ATTACHMENTS[slug];
  if (!entry) continue;
  for (const id of ids) {
    BY_TELEMETRY[id] = {
      name: NAME_FIXES[slug] ?? entry.name,
      src: entry.local_path ? `${entry.local_path}?v=${catalog.accessed_at}` : undefined,
    };
  }
}

export function catalogAttachment(id: string): CatalogAttachmentEntry | undefined {
  return BY_TELEMETRY[id];
}

/** Korean name for a rich-render slug (e.g. "ump45" → "UMP"). */
export function catalogWeaponName(slug: string | null): string | undefined {
  return slug ? WEAPONS[slug]?.name : undefined;
}
