import { describe, expect, it } from "vitest";

import { beforeUserCreate, beforeUserUpdate, hasCurrentConsent } from "../../src/auth/consent";
import { TERMS_VERSION } from "../../src/legal/versions";
import { safeNextPath, V2_ROUTES } from "../../src/v2/data/paths";
import { readLegalOperator, LEGAL_PLACEHOLDER } from "../../src/v2/legal/operator";
import { privacyPolicy } from "../../src/v2/legal/privacy";
import { termsOfService } from "../../src/v2/legal/terms";
import { enabledProviders } from "../../src/v2/scenes/auth/AuthKit";

describe("terms consent (server hooks)", () => {
  const signUp = { path: "/sign-up/email" };

  it("rejects an email sign-up without consent", async () => {
    await expect(beforeUserCreate({ email: "a@b.test" }, signUp)).rejects.toMatchObject({ body: { code: "TERMS_CONSENT_REQUIRED" } });
    await expect(beforeUserCreate({ email: "a@b.test", termsVersion: "2020-01-01", ageConfirmed: true }, signUp)).rejects.toMatchObject({
      body: { code: "TERMS_VERSION_MISMATCH" },
    });
    await expect(beforeUserCreate({ email: "a@b.test", termsVersion: TERMS_VERSION }, signUp)).rejects.toMatchObject({ body: { code: "AGE_CONFIRMATION_REQUIRED" } });
  });

  it("stamps the acceptance time on the server and ignores a client-sent one", async () => {
    const forged = new Date("2000-01-01");
    const res = await beforeUserCreate({ email: "a@b.test", termsVersion: TERMS_VERSION, ageConfirmed: true, termsAcceptedAt: forged }, signUp);
    expect(res?.data.termsVersion).toBe(TERMS_VERSION);
    expect((res?.data.termsAcceptedAt as Date).getTime()).toBeGreaterThan(forged.getTime());
    expect(hasCurrentConsent(res?.data)).toBe(true);
  });

  it("creates social users without consent so the gate can collect it", async () => {
    const res = await beforeUserCreate({ email: "a@b.test", termsAcceptedAt: new Date() }, { path: "/callback/:id" });
    expect(res?.data).toMatchObject({ termsVersion: null, ageConfirmed: null, termsAcceptedAt: null });
    expect(hasCurrentConsent(res?.data)).toBe(false);
  });

  it("validates consent updates and leaves other updates alone", async () => {
    await expect(beforeUserUpdate({ termsVersion: TERMS_VERSION, ageConfirmed: false })).rejects.toMatchObject({ body: { code: "AGE_CONFIRMATION_REQUIRED" } });
    const ok = await beforeUserUpdate({ termsVersion: TERMS_VERSION, ageConfirmed: true });
    expect(ok?.data.termsAcceptedAt).toBeInstanceOf(Date);
    expect((await beforeUserUpdate({ name: "새 이름", termsAcceptedAt: new Date() }))?.data).toEqual({ name: "새 이름" });
  });
});

describe("post-login redirect", () => {
  it.each([
    ["/v2/players/steam/abc", "/v2/players/steam/abc"],
    ["/v2/compare?p=steam:a", "/v2/compare?p=steam:a"],
    ["https://evil.example/v2", V2_ROUTES.account],
    ["//evil.example/v2", V2_ROUTES.account],
    ["/v2\\..\\x", V2_ROUTES.account],
    ["/account", V2_ROUTES.account],
    [null, V2_ROUTES.account],
  ])("%s → %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});

describe("legal documents", () => {
  const op = readLegalOperator({ NEXT_PUBLIC_LEGAL_OPERATOR_NAME: "홍길동", NEXT_PUBLIC_LEGAL_CONTACT_EMAIL: "privacy@example.test" });

  it("publishes the operator identity by default", () => {
    expect(readLegalOperator()).toMatchObject({ configured: true, name: "김재희", officer: "김재희", email: "gogoomandoo1@gmail.com" });
  });

  it("offers Kakao next to Google and Discord regardless of the build flag", () => {
    expect(enabledProviders()).toEqual(["google", "discord", "kakao"]);
  });

  it("flags an unconfigured operator instead of publishing blanks", () => {
    const empty = readLegalOperator({});
    expect(empty.configured).toBe(false);
    expect(empty.email).toBe(LEGAL_PLACEHOLDER);
    expect(readLegalOperator({ NEXT_PUBLIC_LEGAL_OPERATOR_NAME: "x", NEXT_PUBLIC_LEGAL_CONTACT_EMAIL: "not-an-email" }).configured).toBe(false);
    expect(op).toMatchObject({ configured: true, officer: "홍길동", email: "privacy@example.test" });
  });

  it("privacy policy covers every item of 개인정보 보호법 제30조 and 시행령 제31조", () => {
    const doc = privacyPolicy(op);
    const text = JSON.stringify(doc);
    for (const required of [
      "처리 목적", // 법 30조 1호
      "보유 기간", // 2호
      "제3자 제공", // 3호
      "파기 절차", // 3의2호
      "처리의 위탁", // 4호
      "권리·의무 및 행사 방법", // 5호
      "개인정보 보호책임자", // 6호
      "자동 수집 장치", // 7호
      "처리하는 개인정보의 항목", // 시행령 31조 1호
      "국외 이전", // 시행령 31조 2호 (+ 법 28조의8 ②각호)
      "안전성 확보 조치", // 시행령 31조 3호
      "처리방침의 변경",
      "권익침해 구제",
    ]) {
      expect(text, required).toContain(required);
    }
    const overseas = doc.sections.find((s) => s.id === "overseas")!;
    const table = overseas.blocks.find((b) => b.kind === "table");
    expect(table && table.kind === "table" && table.head).toEqual(["이전받는 자(연락처)", "국가", "이전 항목", "이전 시기·방법", "이용 목적", "보유·이용 기간"]);
    expect(text).toContain("거부"); // 28조의8 ②5호: 거부 방법·효과
    expect(text).toContain("privacy@example.test");
  });

  it("terms keep liability for intent / gross negligence (약관규제법 제7조)", () => {
    const text = JSON.stringify(termsOfService(op));
    expect(text).toContain("고의 또는 중대한 과실");
    expect(text).toContain("민사소송법");
    expect(text).toContain("만 14세");
  });
});
