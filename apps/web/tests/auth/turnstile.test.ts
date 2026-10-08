import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  isTurnstileRequired,
  verifyTurnstileToken,
  type TurnstileVerificationInput,
} from "../../src/auth/turnstile";

const WEB_ROOT = join(__dirname, "..", "..");
const AUTH_ROUTE = join(WEB_ROOT, "src", "app", "api", "auth", "[...all]", "route.ts");
const LOGIN_PAGE = join(WEB_ROOT, "src", "app", "[locale]", "(armory)", "login", "page.tsx");
const SIGNUP_PAGE = join(WEB_ROOT, "src", "app", "[locale]", "(armory)", "signup", "page.tsx");
const RESET_PAGE = join(WEB_ROOT, "src", "app", "[locale]", "(armory)", "reset-password", "page.tsx");


describe("Risk-triggered Cloudflare Turnstile verification", () => {
  describe("isTurnstileRequired", () => {
    it("does not require Turnstile on the first normal sign-in (low risk)", () => {
      // Security Invariant: CAPTCHA must not be forced on the first normal login
      const required = isTurnstileRequired({
        riskLevel: "low",
        action: "sign-in",
      });
      expect(required).toBe(false);
    });

    it("does not require Turnstile on low risk sign-up or password reset", () => {
      expect(isTurnstileRequired({ riskLevel: "low", action: "sign-up" })).toBe(false);
      expect(isTurnstileRequired({ riskLevel: "low", action: "password-reset" })).toBe(false);
    });

    it("requires Turnstile when risk is elevated (medium or high)", () => {
      // 4-5 failed attempts: medium risk triggers CAPTCHA challenge
      expect(isTurnstileRequired({ riskLevel: "medium", action: "sign-in" })).toBe(true);
      expect(isTurnstileRequired({ riskLevel: "medium", action: "sign-up" })).toBe(true);
      expect(isTurnstileRequired({ riskLevel: "medium", action: "password-reset" })).toBe(true);

      // >= 6 failed attempts: high risk
      expect(isTurnstileRequired({ riskLevel: "high", action: "sign-in" })).toBe(true);
      expect(isTurnstileRequired({ riskLevel: "high", action: "sign-up" })).toBe(true);
    });
  });

  it("wires the server policy only into protected email-auth POST routes", () => {
    const source = readFileSync(AUTH_ROUTE, "utf8");
    expect(source).toContain("evaluateAuthChallenge");
    expect(source).toContain("recordAuthChallengeOutcome");
    expect(source).toContain("X-Turnstile-Token");
    expect(source).toContain("/sign-in/email");
    expect(source).toContain("/sign-up/email");
    expect(source).toContain("/request-password-reset");
  });

  it("wires challenge state and ephemeral header submission into the three auth pages", () => {
    for (const page of [LOGIN_PAGE, SIGNUP_PAGE, RESET_PAGE]) {
      const source = readFileSync(page, "utf8");
      expect(source).toContain("TurnstileWidget");
      expect(source).toContain("buildTurnstileFetchOptions");
      expect(source).toContain("TURNSTILE_REQUIRED");
      expect(source).toContain("turnstileRequired");
      expect(source).toContain("turnstileToken");
    }
  });

  describe("verifyTurnstileToken", () => {
    it("rejects missing or empty tokens when verification is required", async () => {
      const result = await verifyTurnstileToken({
        token: "",
        remoteIp: "127.0.0.1",
        mode: "test",
      });
      expect(result.success).toBe(false);
      expect(result.error).toBe("MISSING_TURNSTILE_TOKEN");
    });

    it("verifies Cloudflare deterministic test tokens in test mode", async () => {
      // Cloudflare standard test secret/tokens:
      // '1x00000000000000000000AA' always passes
      // '2x00000000000000000000AB' always fails
      const passResult = await verifyTurnstileToken({
        token: "1x00000000000000000000AA",
        remoteIp: "127.0.0.1",
        mode: "test",
      });
      expect(passResult.success).toBe(true);
      expect(passResult.error).toBeUndefined();

      const failResult = await verifyTurnstileToken({
        token: "2x00000000000000000000AB",
        remoteIp: "127.0.0.1",
        mode: "test",
      });
      expect(failResult.success).toBe(false);
      expect(failResult.error).toBe("INVALID_TURNSTILE_TOKEN");
    });

    it("prohibits test mode in production environment", async () => {
      await expect(
        verifyTurnstileToken({
          token: "1x00000000000000000000AA",
          remoteIp: "203.0.113.1",
          mode: "test",
          environment: "production",
        }),
      ).rejects.toThrow(/forbidden in production/i);
    });

    it("requires TURNSTILE_SECRET_KEY in production and rejects test dummy keys", async () => {
      await expect(
        verifyTurnstileToken({
          token: "dummy-real-token",
          remoteIp: "203.0.113.1",
          secretKey: "1x0000000000000000000000000000000AA", // test secret key
          environment: "production",
        }),
      ).rejects.toThrow(/test secret key cannot be used in production/i);

      await expect(
        verifyTurnstileToken({
          token: "dummy-real-token",
          remoteIp: "203.0.113.1",
          secretKey: "",
          environment: "production",
        }),
      ).rejects.toThrow(/TURNSTILE_SECRET_KEY is required in production/i);
    });
  });
});
