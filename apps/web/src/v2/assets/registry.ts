/**
 * v2 asset registry.
 *
 * Resolves telemetry/API identifiers to locally materialized official PUBG
 * assets (pubg/api-assets @ pinned commit, see public/assets/v2/manifest.json)
 * and to human display names from the official dictionaries.
 *
 * Invariant (PRODUCT.md §6, ADR 0003): an unknown identifier NEVER borrows a
 * visually similar asset. It resolves to `known: false` with a human fallback
 * label; the raw id stays available for diagnostics only.
 */
import index from "@/v2/assets/asset-index.generated.json";
import itemNames from "@/v2/assets/data/dictionaries/telemetry/item/itemId.json";
import mapNames from "@/v2/assets/data/dictionaries/telemetry/mapName.json";
import gameModeNames from "@/v2/assets/data/dictionaries/gameMode.json";
import DAMAGE_CAUSER_NAMES from "@/v2/assets/data/dictionaries/telemetry/damageCauserName.json";
import { richWeaponAssetById } from "@/ui/compositions/weaponRegistry";
import { WEAPON_NAME_KO, attachmentNameKo } from "@/v2/assets/names.ko";
import { catalogAttachment, catalogWeaponName } from "@/v2/assets/catalog";
import mapTheme from "@/v2/assets/map-theme.generated.json";
import newsArt from "@/v2/assets/news-art.generated.json";
import { renderSlug } from "@/v2/assets/slotAnchors";

export const V2_ASSET_REVISION = index.source_commit;

type IndexEntry = readonly [src: string, width: number | null, height: number | null];
type IndexGroup = Readonly<Record<string, IndexEntry>>;

export interface ImageAsset {
  src: string;
  width: number | null;
  height: number | null;
}

function groupOf(name: keyof Omit<typeof index, "source_commit">): IndexGroup {
  return index[name] as unknown as IndexGroup;
}

function asImage(entry: IndexEntry | undefined): ImageAsset | undefined {
  if (!entry) return undefined;
  return { src: `${entry[0]}?v=${V2_ASSET_REVISION}`, width: entry[1], height: entry[2] };
}

type NewsArtEntry = { local_path: string; width: number; height: number; sha256: string };
const NEWS_ART = newsArt.items as Record<string, NewsArtEntry>;

/** Official item art cropped from pubg.com news images (tools/import_news_item_art.mjs). */
function newsArtImage(id: string): ImageAsset | undefined {
  const entry = NEWS_ART[id];
  if (!entry) return undefined;
  return { src: `${entry.local_path}?v=${entry.sha256.slice(0, 12)}`, width: entry.width, height: entry.height };
}

const ITEM_NAMES = itemNames as Readonly<Record<string, string>>;
const MAP_NAMES = mapNames as Readonly<Record<string, string>>;
const GAME_MODE_NAMES = gameModeNames as Readonly<Record<string, string>>;

/* ------------------------------------------------------------------ weapons */

export type WeaponCategory = "main" | "handgun" | "melee" | "throwable" | "utility";
export type WeaponClass = "AR" | "DMR" | "SR" | "SMG" | "SG" | "LMG" | "HG" | "MELEE" | "THROW" | "SPECIAL";

export const WEAPON_CLASS_LABEL: Readonly<Record<WeaponClass, string>> = {
  AR: "돌격소총",
  DMR: "지정사수소총",
  SR: "저격소총",
  SMG: "기관단총",
  SG: "산탄총",
  LMG: "경기관총",
  HG: "권총",
  MELEE: "근접 무기",
  THROW: "투척 무기",
  SPECIAL: "특수 무기",
};

/** Curated weapon classes for main-slot weapons (telemetry ids). */
const WEAPON_CLASS_BY_ID: Readonly<Record<string, WeaponClass>> = {
  Item_Weapon_HK416_C: "AR", Item_Weapon_M416_C: "AR", Item_Weapon_M16A4_C: "AR", "Item_Weapon_SCAR-L_C": "AR",
  Item_Weapon_G36C_C: "AR", Item_Weapon_QBZ95_C: "AR", Item_Weapon_K2_C: "AR", Item_Weapon_AUG_C: "AR",
  Item_Weapon_FAMASG2_C: "AR", Item_Weapon_AK47_C: "AR", Item_Weapon_BerylM762_C: "AR", Item_Weapon_Mk47Mutant_C: "AR",
  Item_Weapon_Groza_C: "AR", Item_Weapon_ACE32_C: "AR",
  Item_Weapon_Mini14_C: "DMR", Item_Weapon_Mk12_C: "DMR", Item_Weapon_SKS_C: "DMR", Item_Weapon_FNFal_C: "DMR",
  Item_Weapon_Mk14_C: "DMR", Item_Weapon_VSS_C: "DMR", Item_Weapon_Dragunov_C: "DMR", Item_Weapon_QBU88_C: "DMR",
  Item_Weapon_Kar98k_C: "SR", Item_Weapon_M24_C: "SR", Item_Weapon_AWM_C: "SR", Item_Weapon_Win1894_C: "SR",
  Item_Weapon_Mosin_C: "SR", Item_Weapon_L6_C: "SR",
  Item_Weapon_Thompson_C: "SMG", Item_Weapon_UMP_C: "SMG", Item_Weapon_UZI_C: "SMG", Item_Weapon_Vector_C: "SMG",
  Item_Weapon_MP5K_C: "SMG", Item_Weapon_MP9_C: "SMG", Item_Weapon_P90_C: "SMG", Item_Weapon_JS9_C: "SMG",
  Item_Weapon_BizonPP19_C: "SMG",
  Item_Weapon_Saiga12_C: "SG", Item_Weapon_Winchester_C: "SG", Item_Weapon_Berreta686_C: "SG", Item_Weapon_DP12_C: "SG",
  Item_Weapon_Sawnoff_C: "SG", Item_Weapon_OriginS12_C: "SG",
  Item_Weapon_M249_C: "LMG", Item_Weapon_MG3_C: "LMG", Item_Weapon_DP28_C: "LMG", Item_Weapon_RPD_C: "LMG",
  Item_Weapon_Crossbow_C: "SPECIAL", Item_Weapon_M79_C: "SPECIAL", Item_Weapon_Mortar_C: "SPECIAL",
  Item_Weapon_PanzerFaust100M_C: "SPECIAL",
  Item_Weapon_StunGun_C: "HG",
  Item_Weapon_FlareGun_C: "HG",
  Item_Weapon_M1911_C: "HG", Item_Weapon_M9_C: "HG", Item_Weapon_G18_C: "HG", Item_Weapon_DesertEagle_C: "HG",
  Item_Weapon_NagantM1895_C: "HG", Item_Weapon_Rhino_C: "HG", Item_Weapon_vz61Skorpion_C: "HG",
  Item_Weapon_Mads_QBU88_C: "DMR", Item_Weapon_Duncans_M416_C: "AR",
};

export interface WeaponIdentity {
  id: string;
  known: boolean;
  /** Korean-client display name. */
  name: string;
  /** Official English dictionary name (search/alt use). */
  nameEn: string | null;
  category: WeaponCategory;
  weaponClass: WeaponClass | null;
  classLabel: string | null;
  /** Rich pubg.com weapon-viewer render (preferred dominant image). */
  render?: ImageAsset;
  /** api-assets inventory image. */
  icon?: ImageAsset;
  /** api-assets black/white HUD silhouette. */
  hud?: ImageAsset;
}

export const UNKNOWN_WEAPON_LABEL = "알 수 없는 무기";
export const UNKNOWN_ATTACHMENT_LABEL = "알 수 없는 파츠";

const THROWABLE_IDS = new Set([
  "Item_Weapon_Grenade_C", "Item_Weapon_Grenade_Warmode_C", "Item_Weapon_FlashBang_C", "Item_Weapon_SmokeBomb_C",
  "Item_Weapon_Molotov_C", "Item_Weapon_StickyGrenade_C", "Item_Weapon_BluezoneGrenade_C", "Item_Weapon_DecoyGrenade_C",
  "Item_Weapon_C4_C", "Item_Weapon_SpikeTrap_C", "Item_Weapon_CoverStructDropHandFlare_C",
  "Item_Weapon_Apple_C", "Item_Weapon_Rock_C", "Item_Weapon_Snowball_C",
]);
const MELEE_IDS = new Set([
  "Item_Weapon_Cowbar_C", "Item_Weapon_Machete_C", "Item_Weapon_Pan_C", "Item_Weapon_Sickle_C", "Item_Weapon_Pickaxe_C",
]);

function itemPathOf(id: string): string | undefined {
  return groupOf("items")[id]?.[0];
}

/** Handgun-slot items that are signalling tools, not combat weapons (never lead the Loadout stage). */
const UTILITY_IDS = new Set(["Item_Weapon_FlareGun_C"]);

function categoryOf(id: string): WeaponCategory {
  if (UTILITY_IDS.has(id)) return "utility";
  const path = itemPathOf(id) ?? groupOf("hud")[id]?.[0] ?? "";
  if (path.includes("/Weapon/Main/")) return "main";
  if (path.includes("/Weapon/Handgun/")) return "handgun";
  if (path.includes("/Weapon/Melee/")) return "melee";
  if (path.includes("/Throwable/")) return "throwable";
  if (THROWABLE_IDS.has(id)) return "throwable";
  if (MELEE_IDS.has(id)) return "melee";
  const cls = WEAPON_CLASS_BY_ID[id];
  if (cls === "HG") return "handgun";
  if (cls && cls !== "SPECIAL") return "main";
  return "utility";
}

/**
 * Named variants that the official dictionary itself maps to the same weapon
 * ("Item_Weapon_Duncans_M416_C" = "M416"). They share the base weapon's official art.
 */
const SAME_WEAPON_AS: Readonly<Record<string, string>> = {
  Item_Weapon_Duncans_M416_C: "Item_Weapon_HK416_C",
  Item_Weapon_Mads_QBU88_C: "Item_Weapon_QBU88_C",
  Item_Weapon_M416_C: "Item_Weapon_HK416_C",
  // User decision 2026-09-27: event-named Kar98k variant is presented as the plain Kar98k.
  Item_Weapon_Julies_Kar98k_C: "Item_Weapon_Kar98k_C",
  // User decision 2026-09-27: care-package flare ids are presented as the Flare Gun.
  Item_Weapon_PackageFlare_C: "Item_Weapon_FlareGun_C",
  Item_Weapon_PackageFlare_nonDest_C: "Item_Weapon_FlareGun_C",
  Item_Weapon_PackageFlare_summerland_C: "Item_Weapon_FlareGun_C",
  // Event skins of regular weapons (production ids, 2026-11-07).
  Item_Weapon_Crossbow_Cupid_C: "Item_Weapon_Crossbow_C",
  Item_Weapon_Lunchmeats_AK47_C: "Item_Weapon_AK47_C",
};

/** Zombie-mode variants ("ZU_Item_Weapon_M249_Reward_C", "ZU_Item_Weapon_Secondary_M9_C") are the base weapon. */
function zombieBaseId(id: string): string | undefined {
  if (!id.startsWith("ZU_")) return undefined;
  return id.slice(3).replace(/_Reward_C$/, "_C").replace("Weapon_Secondary_", "Weapon_");
}

/** Telemetry attacks with no weapon item are fists (punch/kick); a few are mortar shells. */
const FISTS: WeaponIdentity = {
  id: "",
  known: true,
  name: "맨손",
  nameEn: null,
  category: "melee",
  weaponClass: "MELEE",
  classLabel: WEAPON_CLASS_LABEL.MELEE,
};

/**
 * Items that appear in weapon telemetry but are not combat items (event props).
 * They are excluded from every v2 weapon surface. User decision 2026-09-27.
 */
const NON_COMBAT_IDS = new Set(["Item_Weapon_Juju_C"]);

export function isExcludedWeaponId(id: string): boolean {
  return NON_COMBAT_IDS.has(id);
}

export function resolveWeapon(id: string): WeaponIdentity {
  if (id === "") return FISTS;
  const artId = SAME_WEAPON_AS[id] ?? zombieBaseId(id) ?? id;
  const aliased = artId !== id;
  // Aliased ids are presented exactly as their base weapon (name, art, class).
  const dictionaryName = aliased ? (ITEM_NAMES[artId] ?? ITEM_NAMES[id]) : ITEM_NAMES[id];
  const icon = asImage(groupOf("items")[artId]) ?? newsArtImage(artId);
  const hud = asImage(groupOf("hud")[artId]);
  const richSrc = richWeaponAssetById(artId);
  const catalogName = catalogWeaponName(renderSlug(richSrc));
  const curatedName = aliased ? (WEAPON_NAME_KO[artId] ?? WEAPON_NAME_KO[id]) : WEAPON_NAME_KO[id];
  const known = Boolean(dictionaryName || icon || richSrc || curatedName);
  const category = known ? categoryOf(artId) : "utility";
  const weaponClass =
    WEAPON_CLASS_BY_ID[artId] ??
    WEAPON_CLASS_BY_ID[id] ??
    (category === "handgun" ? "HG" : category === "melee" ? "MELEE" : category === "throwable" ? "THROW" : null);
  return {
    id,
    known,
    // official Korean catalog name → curated Korean client name → official English dictionary
    name: catalogName ?? curatedName ?? dictionaryName ?? (known ? prettifyId(id) : UNKNOWN_WEAPON_LABEL),
    nameEn: dictionaryName ?? null,
    category,
    weaponClass,
    classLabel: weaponClass ? WEAPON_CLASS_LABEL[weaponClass] : null,
    render: richSrc ? { src: richSrc, width: null, height: null } : undefined,
    icon,
    hud,
  };
}

/** Combat relevance ordering for Loadout: main > handgun > special > melee > throwable > utility/unknown. */
const CATEGORY_RANK: Readonly<Record<WeaponCategory, number>> = {
  main: 0,
  handgun: 1,
  melee: 3,
  throwable: 4,
  utility: 5,
};

export function isCombatWeapon(identity: WeaponIdentity): boolean {
  return identity.known && (identity.category === "main" || identity.category === "handgun");
}

export function weaponCategoryRank(identity: WeaponIdentity): number {
  if (identity.weaponClass === "SPECIAL") return 2;
  return CATEGORY_RANK[identity.category];
}

/* -------------------------------------------------------------- attachments */

export type AttachmentSlot = "muzzle" | "upper" | "lower" | "magazine" | "stock" | "siderail" | "unknown";

export const ATTACHMENT_SLOT_LABEL: Readonly<Record<AttachmentSlot, string>> = {
  muzzle: "총구",
  upper: "조준경",
  lower: "손잡이",
  magazine: "탄창",
  stock: "개머리판",
  siderail: "측면",
  unknown: "기타",
};

export const ATTACHMENT_SLOT_ORDER: readonly AttachmentSlot[] = [
  "upper",
  "muzzle",
  "lower",
  "magazine",
  "stock",
  "siderail",
  "unknown",
];

export interface AttachmentIdentity {
  id: string;
  known: boolean;
  name: string;
  nameEn: string | null;
  slot: AttachmentSlot;
  slotLabel: string;
  icon?: ImageAsset;
  hud?: ImageAsset;
}

export function attachmentSlotOf(id: string): AttachmentSlot {
  const match = /^Item_Attach_Weapon_(Upper|Muzzle|Lower|Magazine|Stock|SideRail)_/i.exec(id);
  if (!match) return "unknown";
  return match[1]!.toLowerCase() as AttachmentSlot;
}

export function resolveAttachment(id: string): AttachmentIdentity {
  const dictionaryName = ITEM_NAMES[id];
  const official = catalogAttachment(id);
  // official catalog render first (covers parts newer than api-assets), then the api-assets inventory image
  const icon =
    (official?.src ? { src: official.src, width: null, height: null } : undefined) ??
    asImage(groupOf("items")[id]) ??
    newsArtImage(id);
  const hud = asImage(groupOf("hud")[id]);
  const known = Boolean(dictionaryName || icon || official);
  const slot = attachmentSlotOf(id);
  return {
    id,
    known,
    name:
      official?.name ?? attachmentNameKo(id, dictionaryName) ?? dictionaryName ?? (known ? prettifyId(id) : UNKNOWN_ATTACHMENT_LABEL),
    nameEn: dictionaryName ?? null,
    slot,
    slotLabel: ATTACHMENT_SLOT_LABEL[slot],
    icon,
    hud,
  };
}

/* ------------------------------------------------------------ damage causers */

/** Telemetry `damageCauserName` → weapon item id where the `Weap<X>_C` → `Item_Weapon_<X>_C` rule fails. */
const CAUSER_TO_ITEM: Readonly<Record<string, string>> = {
  WeapCowbarProjectile_C: "Item_Weapon_Cowbar_C",
  WeapCrossbow_1_C: "Item_Weapon_Crossbow_C",
  WeapDuncansHK416_C: "Item_Weapon_HK416_C",
  WeapJuliesKar98k_C: "Item_Weapon_Kar98k_C",
  WeapLunchmeatsAK47_C: "Item_Weapon_AK47_C",
  WeapMacheteProjectile_C: "Item_Weapon_Machete_C",
  WeapMadsQBU88_C: "Item_Weapon_QBU88_C",
  WeapMosinNagant_C: "Item_Weapon_Mosin_C",
  WeapPanProjectile_C: "Item_Weapon_Pan_C",
  WeapPanzerFaust100M1_C: "Item_Weapon_PanzerFaust100M_C",
  WeapSickleProjectile_C: "Item_Weapon_Sickle_C",
  WeapWin94_C: "Item_Weapon_Win1894_C",
  ProjGrenade_C: "Item_Weapon_Grenade_C",
  ProjMolotov_C: "Item_Weapon_Molotov_C",
  ProjMolotov_DamageField_Direct_C: "Item_Weapon_Molotov_C",
  BP_MolotovFireDebuff_C: "Item_Weapon_Molotov_C",
  BP_FireEffectController_C: "Item_Weapon_Molotov_C",
  ProjStickyGrenade_C: "Item_Weapon_StickyGrenade_C",
  ProjC4_C: "Item_Weapon_C4_C",
};

/** Korean labels for non-weapon causes (zone, falling, vehicles…). */
const CAUSER_KO: Readonly<Record<string, string>> = {
  BlueZoneBomb: "블루존",
  Bluezonebomb_EffectActor_C: "블루존",
  RedZoneBomb_C: "레드존",
  RedZoneBombingField: "레드존",
  PlayerMale_A_C: "주먹",
  PlayerFemale_A_C: "주먹",
  None: "기타",
};

export interface DamageCauserIdentity {
  causer: string;
  name: string;
  weaponId: string | null;
  icon?: ImageAsset;
}

export function resolveDamageCauser(causer: string): DamageCauserIdentity {
  const mapped = CAUSER_TO_ITEM[causer] ?? (/^Weap(.+)$/.exec(causer) ? `Item_Weapon_${causer.slice(4)}` : null);
  if (mapped) {
    const w = resolveWeapon(mapped);
    // small icon, else the HUD art, else the official render (a few weapons such as RPD ship only that)
    if (w.known) return { causer, name: w.name, weaponId: w.id, icon: w.icon ?? w.hud ?? w.render };
  }
  const english = (DAMAGE_CAUSER_NAMES as Record<string, string>)[causer];
  return { causer, name: CAUSER_KO[causer] ?? english ?? (causer ? causer : "알 수 없음"), weaponId: null };
}

/* --------------------------------------------------------------------- maps */

/** Telemetry map key -> art file stem used by pubg/api-assets. */
const MAP_ART_STEM: Readonly<Record<string, string>> = {
  Baltic_Main: "Erangel",
  Erangel_Main: "Erangel",
  Desert_Main: "Miramar",
  Savage_Main: "Sanhok",
  DihorOtok_Main: "Vikendi",
  Summerland_Main: "Karakin",
  Chimera_Main: "Paramo",
  Heaven_Main: "Haven",
  Tiger_Main: "Taego",
  Kiki_Main: "Deston",
  Neon_Main: "Rondo",
  Range_Main: "Camp_Jackal",
};

/**
 * Telemetry world size (cm, square, origin top-left) per map — PUBG API docs, "Telemetry
 * Objects › Location". Rondo is an 8×8 km map like the other 816,000 maps.
 */
const MAP_WORLD_SIZE: Readonly<Record<string, number>> = {
  Erangel: 816_000,
  Miramar: 816_000,
  Taego: 816_000,
  Vikendi: 816_000,
  Deston: 816_000,
  Rondo: 816_000,
  Sanhok: 408_000,
  Paramo: 306_000,
  Karakin: 204_000,
  Camp_Jackal: 204_000,
  Haven: 102_000,
};

/** Korean display names (official Korean client names). */
const MAP_KO: Readonly<Record<string, string>> = {
  Erangel: "에란겔",
  Miramar: "미라마",
  Sanhok: "사녹",
  Vikendi: "비켄디",
  Karakin: "카라킨",
  Paramo: "파라모",
  Haven: "헤이븐",
  Taego: "태이고",
  Deston: "데스턴",
  Rondo: "론도",
  Camp_Jackal: "캠프 자칼",
};

export interface MapIdentity {
  key: string;
  known: boolean;
  /** Canonical English name, e.g. "Erangel". */
  name: string;
  nameKo: string;
  /** pubg/api-assets art stem (e.g. "Erangel"); keys the high-resolution tile pyramid. */
  stem?: string;
  /** Full minimap art without labels (Match scene background). */
  art?: ImageAsset;
  /** Map selection key art (Home strip / Recent Form thumbnails). */
  selection?: ImageAsset;
  /** Telemetry world size in cm (x/y range); null when unknown — never plot positions then. */
  worldSize: number | null;
  /** Official in-game scene from the pubg.com map page (landscape mood image, never the minimap). */
  theme?: ImageAsset;
}

type ThemeEntry = { local_path: string; width: number; height: number; sha256: string };
const MAP_THEME = mapTheme.maps as Record<string, ThemeEntry>;
function themeImage(stem: string | undefined): ImageAsset | undefined {
  const e = stem ? MAP_THEME[stem] : undefined;
  return e ? { src: `${e.local_path}?v=${e.sha256.slice(0, 12)}`, width: e.width, height: e.height } : undefined;
}

export function resolveMap(key: string): MapIdentity {
  const stem = MAP_ART_STEM[key];
  const name = stem ? stem.replace("_", " ") : MAP_NAMES[key];
  if (!stem && !name) {
    return { key, known: false, name: "알 수 없는 맵", nameKo: "알 수 없는 맵", worldSize: null };
  }
  return {
    key,
    known: true,
    name: name ?? key,
    nameKo: (stem && MAP_KO[stem]) ?? name ?? key,
    stem,
    art: stem ? asImage(groupOf("maps")[`${stem}_Main_No_Text_Low_Res`]) : undefined,
    selection: stem ? asImage(groupOf("mapSelection")[stem]) : undefined,
    worldSize: (stem && MAP_WORLD_SIZE[stem]) || null,
    theme: themeImage(stem),
  };
}

/** URL slug of a lobby map ("Tiger_Main" -> "taego"), or null when the map has no page. */
export function mapSlug(key: string): string | null {
  return LOBBY_MAPS.includes(key) ? (resolveMap(key).stem?.toLowerCase().replace("_", "-") ?? null) : null;
}

/** Inverse of `mapSlug`: the telemetry map key for a slug in the URL. */
export function mapKeyFromSlug(slug: string): string | null {
  return LOBBY_MAPS.find((key) => mapSlug(key) === slug.toLowerCase()) ?? null;
}

/** Maps that have selection art, in lobby order (Home strip). */
export const LOBBY_MAPS: readonly string[] = [
  "Baltic_Main",
  "Desert_Main",
  "Tiger_Main",
  "DihorOtok_Main",
  "Kiki_Main",
  "Savage_Main",
  "Neon_Main",
  "Summerland_Main",
  "Chimera_Main",
];

/* ---------------------------------------------------------------- insignias */

export const RANK_TIERS = ["Bronze", "Silver", "Gold", "Platinum", "Crystal", "Diamond", "Master", "Survivor"] as const;

const TIER_KO: Readonly<Record<string, string>> = {
  Bronze: "브론즈",
  Silver: "실버",
  Gold: "골드",
  Platinum: "플래티넘",
  Crystal: "크리스탈",
  Diamond: "다이아몬드",
  Master: "마스터",
  Survivor: "서바이버",
  Unranked: "배치 전",
};

const ROMAN = ["", "I", "II", "III", "IV", "V"] as const;

export interface RankIdentity {
  ranked: boolean;
  tier: string;
  subTier: number | null;
  label: string;
  labelKo: string;
  insignia?: ImageAsset;
}

/**
 * Accepts `rank_tier` such as "Platinum-3", or tier + sub-tier parts.
 * A tier without official insignia art returns no image (never a look-alike).
 */
export function resolveRank(rankTier: string | null | undefined, tier?: string | null): RankIdentity {
  const raw = (rankTier ?? tier ?? "").trim();
  const match = /^([A-Za-z]+)(?:[-\s]?(\d))?$/.exec(raw);
  if (!raw || !match || /^unranked$/i.test(match[1]!)) {
    return {
      ranked: false,
      tier: "Unranked",
      subTier: null,
      label: "UNRANKED",
      labelKo: TIER_KO.Unranked!,
      insignia: asImage(groupOf("insignias").Unranked),
    };
  }
  const name = match[1]!.charAt(0).toUpperCase() + match[1]!.slice(1).toLowerCase();
  const sub = match[2] ? Number(match[2]) : null;
  const stem = sub ? `${name}-${sub}` : name;
  // api-assets covers Bronze–Master; Crystal/Survivor (Update 36.1) come from tools/import_news_item_art.mjs (600px community renders).
  const insignia =
    asImage(groupOf("insignias")[stem]) ??
    (sub ? undefined : asImage(groupOf("insignias")[name])) ??
    newsArtImage(`Insignia_${stem}`) ??
    newsArtImage(`Insignia_${name}`) ??
    newsArtImage(`Insignia_${name}-1`);
  return {
    ranked: true,
    tier: name,
    subTier: sub,
    label: `${name.toUpperCase()}${sub ? ` ${ROMAN[sub] ?? sub}` : ""}`,
    labelKo: `${TIER_KO[name] ?? name}${sub ? ` ${sub}` : ""}`,
    insignia,
  };
}

/* ---------------------------------------------------------------- game modes */

export interface GameModeIdentity {
  key: string;
  label: string;
  labelKo: string;
  perspective: "TPP" | "FPP" | null;
  teamSize: "solo" | "duo" | "squad" | null;
}

const TEAM_KO = { solo: "솔로", duo: "듀오", squad: "스쿼드" } as const;

export function resolveGameMode(key: string): GameModeIdentity {
  const team = /(solo|duo|squad)/.exec(key)?.[1] as GameModeIdentity["teamSize"] | undefined;
  const perspective = key.endsWith("-fpp") ? "FPP" : team ? "TPP" : null;
  const english = GAME_MODE_NAMES[key] ?? key;
  const labelKo = team ? `${TEAM_KO[team]}${perspective === "FPP" ? " 1인칭" : ""}` : english;
  return { key, label: english, labelKo, perspective, teamSize: team ?? null };
}

/* ----------------------------------------------------------------- mastery */

/**
 * Survival Mastery nameplate from pubg/api-assets (`Nameplates/Level_<N>`): the plate for the
 * level bracket N (N = level rounded down to 10). Brackets without a published plate get none.
 * Weapon-mastery tier emblems are not mapped: api-assets does not publish the tier→emblem order.
 */
export function survivalNameplate(level: number | null | undefined): ImageAsset | undefined {
  if (level == null || level < 10) return undefined;
  return asImage(groupOf("survivalNameplates")[`Level_${Math.floor(level / 10) * 10}`]);
}

/* ------------------------------------------------------------------- misc */

export function killfeedIcon(name: string): ImageAsset | undefined {
  return asImage(groupOf("killfeed")[name]);
}

export function carePackageIcon(state: "Normal" | "Flying" | "Open"): ImageAsset | undefined {
  return asImage(groupOf("carePackage")[`CarePackage_${state}`]);
}

function prettifyId(id: string): string {
  return id
    .replace(/^Item_(Weapon|Attach_Weapon_[A-Za-z]+)_/, "")
    .replace(/_C$/, "")
    .replace(/_/g, " ");
}


const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Weapon ids an official patch-note item refers to: a class token ("LMG") means every weapon of that
 * class, otherwise the item must equal a weapon's official English or Korean name (case and
 * punctuation ignored, e.g. "M249", "DP-28" = "DP28"). Unknown items match nothing.
 */
export function weaponIdsForPatchItem(item: string): string[] {
  const ids = Object.keys(WEAPON_CLASS_BY_ID).filter((id) => !SAME_WEAPON_AS[id]);
  if (item in WEAPON_CLASS_LABEL) return ids.filter((id) => WEAPON_CLASS_BY_ID[id] === item);
  const key = compact(item);
  if (!key) return [];
  return ids.filter((id) => {
    const w = resolveWeapon(id);
    return compact(w.nameEn ?? "") === key || compact(w.name) === key;
  });
}

/** True when the patch item refers to the weapon (aliases such as M416 = HK416 included). */
export function patchItemMatchesWeapon(item: string, weaponId: string): boolean {
  const base = SAME_WEAPON_AS[weaponId] ?? weaponId;
  return weaponIdsForPatchItem(item).some((id) => (SAME_WEAPON_AS[id] ?? id) === base);
}
