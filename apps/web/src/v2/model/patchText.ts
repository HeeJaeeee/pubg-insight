/**
 * English text for the parsed (Korean) patch-note changes. The backend stores the stat label and the
 * numbers exactly as the official Korean note words them; phrases and units are mapped here, anything
 * unknown stays Korean rather than being guessed.
 */

/** Whole-string labels (section headings), checked before the phrase pass. */
const EXACT: Readonly<Record<string, string>> = {
  "메타 로테이션": "Meta rotation",
  "기타": "Other",
  "연사": "Auto",
  "단발": "Single",
  "점사": "Burst",
  "(PC) 대난투": "(PC) Brawl",
  "경쟁전": "Ranked",
  "그 외 (권총, 석궁 등)": "Others (pistols, crossbows, etc.)",
  "두카티 컨테이너": "Ducati container",
  "로비": "Lobby",
  "마스터리 메달": "Mastery medals",
  "부착물 업데이트": "Attachment update",
  "부활 시스템": "Revive system",
  "비조준 사격": "Hip fire",
  "사용자 지정 매치": "Custom match",
  "서바이버 패스: 도시 속 동물들": "Survivor Pass: Animals in the City",
  "설문": "Survey",
  "세부 사항": "Details",
  "스폰": "Spawns",
  "스폰 변경": "Spawn changes",
  "신규 기능": "New features",
  "신규 부착물: 제동기": "New attachment: Muzzle brake",
  "운전석 사격": "Driver-seat shooting",
  "월드": "World",
  "유틸리티 벨트": "Utility belt",
  "일부 총기 삭제 안내": "Notice: some weapons removed",
  "일정": "Schedule",
  "저지력": "Stopping power",
  "저지력 변경 사항": "Stopping power changes",
  "제동기": "Muzzle brake",
  "제작소": "Crafting",
  "제작소: 할리데이비슨™": "Crafting: Harley-Davidson™",
  "제작소 패스: 2025 설맞이 대축제": "Crafting Pass: 2025 Lunar New Year Festival",
  "쵸크": "Choke",
  "콜라보레이션: 두카티": "Collaboration: Ducati",
  "콜라보레이션: 발렌시아가": "Collaboration: Balenciaga",
  "토미 건": "Tommy Gun",
  "링스 AMR": "Lynx AMR",
  "돌격소총(AR) / 경기관총(LMG) / 지정사수소총(DMR)": "AR / LMG / DMR",
};

/** Phrases seen in the official Korean notes 38.1-43.2; applied longest first (see `byLength`). */
const PHRASE_LIST: readonly (readonly [string, string])[] = [
  ["서서 사격 시", "Standing"],
  ["앉아서 사격 시", "Crouching"],
  ["엎드려 사격 시", "Prone"],
  ["반동 제어 효과", "recoil control"],
  ["차량 대상 피해량", "damage to vehicles"],
  ["무기 전환 시간", "weapon swap time"],
  ["재장전 시간", "reload time"],
  ["조준 속도", "ADS speed"],
  ["월드 스폰량", "world spawn rate"],
  ["수직 반동", "vertical recoil"],
  ["수평 반동 최대값", "max horizontal recoil"],
  ["수평 반동", "horizontal recoil"],
  ["탄 퍼짐", "bullet spread"],
  ["발사 속도", "fire rate"],
  ["총구 속도", "muzzle velocity"],
  ["초기 탄속", "bullet speed"],
  ["탄속", "bullet speed"],
  ["장탄수", "magazine size"],
  ["받는 피해량", "damage taken"],
  ["피해량", "damage"],
  ["데미지", "damage"],
  ["반동", "recoil"],
  ["총기 유형", "weapon type"],
  ["사용 탄약", "ammo type"],
  ["사격 모드", "fire mode"],
  ["탄창 부착물", "magazine attachment"],
  ["개머리판 부착물", "stock attachment"],
  ["트렁크 수납 시 무게", "trunk storage weight"],
  ["모든 AR/LMG 탄창", "all AR/LMG magazines"],
  ["모든 AR/LMG 개머리판", "all AR/LMG stocks"],
  ["경기관총(LMG)", "LMG (light machine gun)"],
  ["신규 총기:", "New weapon:"],
  ["밸런스 조정", "balance changes"],
  ["리밸런스", "rebalance"],
  ["판처파우스트", "Panzerfaust"],
  ["발사 속도가 드라구노프, Mk14 제외", "fire rate (except Dragunov, Mk14)"],
  ["경우, 발사 속도", "fire rate (conditional)"],
  ["사격 지속 시 정확도", "accuracy while firing continuously"],
  ["비조준 사격 정확도", "hip-fire accuracy"],
  ["견착 조준 사격 정확도", "shouldered ADS accuracy"],
  ["기본 이동 속도", "base movement speed"],
  ["전력질주 속도", "sprint speed"],
  ["이동 속도", "movement speed"],
  ["9mm 탄약의 무게", "9mm ammo weight"],
  ["펌프 액션 시간", "pump action time"],
  ["벡터 & 토미 건", "Vector & Tommy Gun"],
  ["드라구노프", "Dragunov"],
  ["기관단총", "submachine guns"],
  ["돌격소총", "assault rifles"],
  ["지정사수소총", "designated marksman rifles"],
  ["경기관총", "light machine guns"],
  ["산탄총", "shotguns"],
  ["저격소총", "sniper rifles"],
  ["감소", "decrease"],
  ["증가", "increase"],
];
const PHRASES = [...PHRASE_LIST].sort((x, y) => y[0].length - x[0].length);

const UNITS: readonly (readonly [RegExp, string])[] = [
  [/약\s*(\d)/g, "about $1"],
  [/(\d)\s*%\s*감소/g, "$1% decrease"],
  [/(\d)\s*%\s*증가/g, "$1% increase"],
  [/(\d)\s*초/g, "$1 s"],
  [/(\d)\s*배/g, "$1×"],
  [/(\d)\s*미터/g, "$1 m"],
  [/(\d)\s*발/g, "$1 rounds"],
];

function replacePhrases(text: string): string {
  const exact = EXACT[text.trim()];
  if (exact) return exact;
  const season = /^시즌 (\d+)( 보상)?$/.exec(text.trim());
  if (season) return `Season ${season[1]}${season[2] ? " rewards" : ""}`;
  let out = text;
  for (const [ko, en] of PHRASES) out = out.split(ko).join(en);
  // all or nothing: a half-translated label ("Auto 속도") reads worse than the official Korean one
  if (/[가-힣]/.test(out)) return text;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

export function patchStat(stat: string, locale: string): string {
  return locale === "en" ? replacePhrases(stat) : stat;
}

export function patchValue(text: string, locale: string): string {
  if (locale !== "en") return text;
  const out = UNITS.reduce((s, [re, to]) => s.replace(re, to), text);
  // value texts can also be phrases ("연사", "경기관총(LMG)"): keep the sentence case of the numbers/units
  return /[가-힣]/.test(out) ? replacePhrases(out) : out;
}
