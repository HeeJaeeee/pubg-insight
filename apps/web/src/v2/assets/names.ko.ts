/**
 * Korean display names following the Korean PUBG client.
 * Model designations that the Korean client keeps in Latin (AKM, M24, SCAR-L…)
 * stay as-is; descriptive names are Korean (판처파우스트, 베릴 M762, 수류탄…).
 * Unmapped ids fall back to the official English dictionary name, and ids
 * absent from every source stay "알 수 없는 …" (never guessed).
 */

export const WEAPON_NAME_KO: Readonly<Record<string, string>> = {
  // AR
  Item_Weapon_HK416_C: "M416",
  Item_Weapon_M416_C: "M416",
  Item_Weapon_Duncans_M416_C: "M416",
  Item_Weapon_AK47_C: "AKM",
  Item_Weapon_AUG_C: "AUG",
  Item_Weapon_BerylM762_C: "베릴 M762",
  Item_Weapon_G36C_C: "G36C",
  Item_Weapon_Groza_C: "그로자",
  Item_Weapon_K2_C: "K2",
  Item_Weapon_M16A4_C: "M16A4",
  Item_Weapon_Mk47Mutant_C: "Mk47 뮤턴트",
  Item_Weapon_QBZ95_C: "QBZ",
  "Item_Weapon_SCAR-L_C": "SCAR-L",
  Item_Weapon_ACE32_C: "ACE32",
  Item_Weapon_FAMASG2_C: "FAMAS",
  // DMR
  Item_Weapon_Dragunov_C: "드라구노프",
  Item_Weapon_FNFal_C: "SLR",
  Item_Weapon_Mini14_C: "Mini14",
  Item_Weapon_Mk12_C: "Mk12",
  Item_Weapon_Mk14_C: "Mk14",
  Item_Weapon_QBU88_C: "QBU",
  Item_Weapon_Mads_QBU88_C: "QBU",
  Item_Weapon_SKS_C: "SKS",
  Item_Weapon_VSS_C: "VSS",
  // SR
  Item_Weapon_AWM_C: "AWM",
  Item_Weapon_Kar98k_C: "Kar98k",
  Item_Weapon_L6_C: "링스 AMR",
  Item_Weapon_M24_C: "M24",
  Item_Weapon_Mosin_C: "모신 나강",
  Item_Weapon_Win1894_C: "Win94",
  // SMG
  Item_Weapon_BizonPP19_C: "PP-19 비존",
  Item_Weapon_JS9_C: "JS9",
  Item_Weapon_MP5K_C: "MP5K",
  Item_Weapon_MP9_C: "MP9",
  Item_Weapon_P90_C: "P90",
  Item_Weapon_Thompson_C: "토미건",
  Item_Weapon_UMP_C: "UMP45",
  Item_Weapon_UZI_C: "마이크로 UZI",
  Item_Weapon_Vector_C: "벡터",
  // SG
  Item_Weapon_Berreta686_C: "S686",
  Item_Weapon_DP12_C: "DBS",
  Item_Weapon_OriginS12_C: "O12",
  Item_Weapon_Saiga12_C: "S12K",
  Item_Weapon_Sawnoff_C: "소드오프",
  Item_Weapon_Winchester_C: "S1897",
  // LMG
  Item_Weapon_DP28_C: "DP-28",
  Item_Weapon_M249_C: "M249",
  Item_Weapon_MG3_C: "MG3",
  Item_Weapon_RPD_C: "RPD",
  // HG
  Item_Weapon_DesertEagle_C: "데저트 이글",
  Item_Weapon_G18_C: "P18C",
  Item_Weapon_M1911_C: "P1911",
  Item_Weapon_M9_C: "P92",
  Item_Weapon_NagantM1895_C: "R1895",
  Item_Weapon_Rhino_C: "R45",
  Item_Weapon_vz61Skorpion_C: "스콜피온",
  Item_Weapon_FlareGun_C: "플레어건",
  Item_Weapon_StunGun_C: "스턴건",
  // special
  Item_Weapon_Crossbow_C: "석궁",
  Item_Weapon_M79_C: "M79",
  Item_Weapon_Mortar_C: "박격포",
  Item_Weapon_PanzerFaust100M_C: "판처파우스트",
  // melee
  Item_Weapon_Cowbar_C: "쇠지렛대",
  Item_Weapon_Machete_C: "마체테",
  Item_Weapon_Pan_C: "프라이팬",
  Item_Weapon_Sickle_C: "낫",
  Item_Weapon_Pickaxe_C: "곡괭이",
  // throwables / utility
  Item_Weapon_Grenade_C: "수류탄",
  Item_Weapon_Grenade_Warmode_C: "수류탄",
  Item_Weapon_FlashBang_C: "섬광탄",
  Item_Weapon_SmokeBomb_C: "연막탄",
  Item_Weapon_Molotov_C: "화염병",
  Item_Weapon_StickyGrenade_C: "점착 폭탄",
  Item_Weapon_BluezoneGrenade_C: "블루존 수류탄",
  Item_Weapon_DecoyGrenade_C: "디코이 수류탄",
  Item_Weapon_C4_C: "C4",
  Item_Weapon_SpikeTrap_C: "스파이크 트랩",
  Item_Weapon_Drone_C: "드론",
  Item_Weapon_Spotter_Scope_C: "관측 스코프",
  Item_Weapon_TacPack_C: "전술 배낭",
  Item_Weapon_TraumaBag_C: "트라우마 백",
  Item_Weapon_BlueChipDetector_C: "블루칩 탐지기",
  // newer ids absent from api-assets; names verified in official pubg.com patch notes
  Item_Weapon_CoverStructDropHandFlare_C: "긴급 엄폐 신호탄", // Emergency Cover Flare (news 9690)
  Item_Weapon_Boxed_Flamethrower_C: "화염방사기",
  Item_Weapon_Boxed_GrenadeLauncher_C: "유탄발사기",
  Item_Weapon_Ziplinegun_C: "집라인 건", // news 8725
  Item_Weapon_Juju_C: "Mysterious Orb", // PUBG x 주술회전 starting-island item (news 10991); Korean name not published in text
  Item_Weapon_Apple_C: "사과",
  Item_Weapon_Rock_C: "돌",
  Item_Weapon_Snowball_C: "눈덩이",
};

/** Ordered id pattern → Korean base name. First match wins. */
const ATTACHMENT_BASE_KO: ReadonlyArray<readonly [RegExp, string]> = [
  [/_Upper_ACOG_/, "4배율 스코프"],
  [/_Upper_Aimpoint_/, "2배율 스코프"],
  [/_Upper_CQBSS_/, "8배율 스코프"],
  [/_Upper_PM2_/, "15배율 스코프"],
  [/_Upper_Scope3x_/, "3배율 스코프"],
  [/_Upper_Scope6x_/, "6배율 스코프"],
  [/_Upper_Thermal_/, "열화상 스코프"],
  [/_Upper_DotSight_/, "레드 도트 사이트"],
  [/_Upper_Holosight_/, "홀로그램 조준경"],
  [/_SideRail_DotSight_RMR_/, "캔티드 사이트"],
  [/_Muzzle_Choke_/, "초크"],
  [/_Muzzle_Duckbill_/, "덕빌"],
  [/_Muzzle_Compensator_/, "보정기"],
  [/_Muzzle_FlashHider_/, "소염기"],
  [/_Muzzle_Suppressor_/, "소음기"],
  [/_Lower_AngledForeGrip_/, "앵글 손잡이"],
  [/_Lower_Foregrip_Crossbow/, "석궁 손잡이"],
  [/_Lower_Foregrip_/, "수직 손잡이"],
  [/_Lower_HalfGrip_/, "하프 그립"],
  [/_Lower_LaserPointer_/, "레이저 사이트"],
  [/_Lower_LightweightForeGrip_/, "경량 그립"],
  [/_Lower_ThumbGrip_/, "엄지 그립"],
  [/_Lower_QuickDraw_Large_Crossbow_/, "석궁 화살통"],
  [/_Magazine_ExtendedQuickDraw_/, "대용량 퀵드로우 탄창"],
  [/_Magazine_Extended_/, "대용량 탄창"],
  [/_Magazine_QuickDraw_/, "퀵드로우 탄창"],
  [/_Stock_AR_Composite_/, "전술 개머리판"],
  [/_Stock_AR_HeavyStock_/, "중량 개머리판"],
  [/_Stock_Shotgun_BulletLoops_/, "산탄총 탄띠"],
  [/_Stock_SniperRifle_BulletLoops_/, "저격총 탄띠"],
  [/_Stock_SniperRifle_CheekPad_/, "칙 패드"],
  [/_Stock_UZI_/, "마이크로 UZI 개머리판"],
];

const CLASS_KO: Readonly<Record<string, string>> = { Handgun: "권총" };

/**
 * Korean attachment name. The weapon-class compatibility suffix of the official
 * dictionary name ("(AR, DMR, S12K)") is kept, with "Handgun" localized.
 */
export function attachmentNameKo(id: string, dictionaryName: string | undefined): string | undefined {
  const base = ATTACHMENT_BASE_KO.find(([re]) => re.test(id))?.[1];
  if (!base) return undefined;
  const suffix = dictionaryName ? /\(([^)]+)\)\s*$/.exec(dictionaryName)?.[1] : undefined;
  if (!suffix) return base;
  const localized = suffix
    .split(",")
    .map((s) => CLASS_KO[s.trim()] ?? s.trim())
    .join(", ");
  return `${base}(${localized})`;
}
