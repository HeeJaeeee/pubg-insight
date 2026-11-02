/**
 * English text for the parsed (Korean) patch-note changes. The backend stores the stat label and the
 * numbers exactly as the official Korean note words them; phrases and units are mapped here, anything
 * unknown stays Korean rather than being guessed.
 */

/** Longest first: a longer phrase must win over the shorter one it contains. */
const PHRASES: readonly (readonly [string, string])[] = [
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
  ["밸런스 조정", "balance changes"],
];

const UNITS: readonly (readonly [RegExp, string])[] = [
  [/(\d)\s*%\s*감소/g, "$1% decrease"],
  [/(\d)\s*%\s*증가/g, "$1% increase"],
  [/(\d)\s*초/g, "$1 s"],
  [/(\d)\s*배/g, "$1×"],
  [/(\d)\s*미터/g, "$1 m"],
  [/(\d)\s*발/g, "$1 rounds"],
];

function replacePhrases(text: string): string {
  let out = text;
  for (const [ko, en] of PHRASES) out = out.split(ko).join(en);
  return out.charAt(0).toUpperCase() + out.slice(1);
}

export function patchStat(stat: string, locale: string): string {
  return locale === "en" ? replacePhrases(stat) : stat;
}

export function patchValue(text: string, locale: string): string {
  return locale === "en" ? UNITS.reduce((s, [re, to]) => s.replace(re, to), text) : text;
}
