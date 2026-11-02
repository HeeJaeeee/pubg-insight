import { describe, expect, it } from "vitest";
import corpus from "./fixtures-patch-corpus.json";
import { patchStat, patchValue } from "@/v2/model/patchText";

describe("patch note English text", () => {
  it("translates the live 43.1 stats and units in English only", () => {
    expect(patchStat("서서 사격 시 반동 제어 효과", "en")).toBe("Standing recoil control");
    expect(patchStat("엎드려 사격 시 반동 제어 효과", "en")).toBe("Prone recoil control");
    expect(patchStat("차량 대상 피해량", "en")).toBe("Damage to vehicles");
    expect(patchStat("조준 속도", "en")).toBe("ADS speed");
    expect(patchStat("월드 스폰량", "en")).toBe("World spawn rate");
    expect(patchStat("LMG 밸런스 조정", "en")).toBe("LMG balance changes");
    expect(patchValue("0.30초 → 0.37초", "en")).toBe("0.30 s → 0.37 s");
    expect(patchValue("1.1배 → 1.0배", "en")).toBe("1.1× → 1.0×");
    expect(patchValue("10% 감소", "en")).toBe("10% decrease");
    expect(patchValue("30% 증가", "en")).toBe("30% increase");
    expect(patchStat("조준 속도", "ko")).toBe("조준 속도");
    expect(patchValue("0.30초", "ko")).toBe("0.30초");
  });

  it("leaves no Hangul in any stat, item, section or value the official notes 38.1-43.2 produced", () => {
    const stats = [
      "앉아서 사격 시 반동 제어 효과", "차량 대상 피해량", "서서 사격 시 반동 제어 효과", "엎드려 사격 시 반동 제어 효과", "조준 속도", "월드 스폰량",
      "재장전 시간", "수평 반동 최대값", "총기 유형", "사용 탄약", "사격 모드", "피해량", "탄속", "발사 속도", "탄창 부착물", "개머리판 부착물",
      "신규 총기: RPD", "LMG 리밸런스", "LMG 밸런스 조정", "메타 로테이션", "기타", "트렁크 수납 시 무게", "판처파우스트", "SLR", "Mk12", "MP5K",
    ];
    const values = ["약 25% 감소", "30% 감소", "1.1배 → 1.0배", "0.30초 → 0.37초", "경기관총(LMG)", "7.62mm", "연사", "43", "735m/s", "750 RPM", "모든 AR/LMG 탄창", "모든 AR/LMG 개머리판", "840m/s → 870m/s", "100 → 130"];
    for (const s of stats) expect(patchStat(s, "en"), s).not.toMatch(/[가-힣]/);
    for (const v of values) expect(patchValue(v, "en"), v).not.toMatch(/[가-힣]/);
    expect(patchStat("신규 총기: RPD", "en")).toBe("New weapon: RPD");
    expect(patchStat("수평 반동 최대값", "en")).toBe("Max horizontal recoil");
    expect(patchValue("약 25% 감소", "en")).toBe("about 25% decrease");
    expect(patchValue("연사", "en")).toBe("Auto");
    expect(patchStat("기타", "en")).toBe("Other");
  });

  it("covers every label and value in the 36 official notes 31.1-43.2 (corpus pulled 2026-11-02)", () => {
    const missing = [
      ...corpus.labels.filter((l) => /[가-힣]/.test(patchStat(l, "en"))).map((l) => `label: ${l}`),
      ...corpus.values.filter((v) => /[가-힣]/.test(patchValue(v, "en"))).map((v) => `value: ${v}`),
    ];
    expect(missing).toEqual([]);
  });

  it("never returns a half-translated label", () => {
    expect(patchStat("연사 속도", "en")).toBe("연사 속도");
    expect(patchStat("반동 회복", "en")).toBe("반동 회복");
  });
});
