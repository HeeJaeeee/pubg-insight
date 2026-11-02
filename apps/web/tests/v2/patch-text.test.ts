import { describe, expect, it } from "vitest";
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
});
