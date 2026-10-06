import { describe, expect, it } from "vitest";

import { checkPasswordPolicy, type PasswordBreachChecker } from "../../src/auth/password-policy";

describe("Phase 3 password policy", () => {
  it("rejects below 15 characters and accepts 15/128 Unicode passphrases", async () => {
    const checker: PasswordBreachChecker = { check: async () => ({ compromised: false }) };
    await expect(checkPasswordPolicy("12345678901234", checker)).resolves.toMatchObject({
      accepted: false,
      reason: "too_short",
    });
    await expect(checkPasswordPolicy("가".repeat(15), checker)).resolves.toMatchObject({
      accepted: true,
    });
    await expect(checkPasswordPolicy("a".repeat(128), checker)).resolves.toMatchObject({
      accepted: true,
    });
  });

  it("rejects over 128 characters without imposing composition rules", async () => {
    const checker: PasswordBreachChecker = { check: async () => ({ compromised: false }) };
    await expect(checkPasswordPolicy("a".repeat(129), checker)).resolves.toMatchObject({
      accepted: false,
      reason: "too_long",
    });
    await expect(checkPasswordPolicy("long pass phrase with spaces", checker)).resolves.toMatchObject({
      accepted: true,
    });
  });

  it("rejects locally compromised passwords before any remote request", async () => {
    let calls = 0;
    const checker: PasswordBreachChecker = {
      check: async () => {
        calls += 1;
        return { compromised: false };
      },
    };
    await expect(
      checkPasswordPolicy("correct horse battery staple", checker, {
        localCompromisedPasswords: new Set(["correct horse battery staple"]),
      }),
    ).resolves.toMatchObject({ accepted: false, reason: "compromised" });
    expect(calls).toBe(0);
  });
});
