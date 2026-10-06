import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildTwoFactorPolicy,
  calculateTwoFactorLockout,
  isTwoFactorRequiredForRole,
  validateTotpCodeFormat,
} from "../../src/auth/two-factor";

const WEB_ROOT = join(__dirname, "..", "..");
const SERVER = join(WEB_ROOT, "src", "auth", "server.ts");
const CLIENT = join(WEB_ROOT, "src", "auth", "client.ts");

describe("Two-factor authentication (TOTP & Backup Codes) policy", () => {
  describe("buildTwoFactorPolicy", () => {
    it("configures TOTP with PUBG Insight issuer and encrypted backup codes", () => {
      const policy = buildTwoFactorPolicy();

      expect(policy.enabled).toBe(true);
      expect(policy.issuer).toBe("PUBG Insight");
      expect(policy.backupCodes.storeBackupCodes).toBe("encrypted");
      expect(policy.backupCodes.amount).toBe(10);
      expect(policy.backupCodes.length).toBe(10);
      expect(policy.maximumFailedAttempts).toBe(5);
      expect(policy.lockoutDurationSeconds).toBe(300);
    });
  });

  describe("isTwoFactorRequiredForRole", () => {
    it("enforces mandatory 2FA for admin accounts while remaining optional for users", () => {
      // Security Invariant: normal users may enable TOTP; admins must have TOTP
      expect(isTwoFactorRequiredForRole("user")).toBe(false);
      expect(isTwoFactorRequiredForRole("admin")).toBe(true);
    });
  });

  describe("validateTotpCodeFormat", () => {
    it("accepts valid 6-digit numeric TOTP codes", () => {
      expect(validateTotpCodeFormat("123456")).toBe(true);
      expect(validateTotpCodeFormat("000000")).toBe(true);
      expect(validateTotpCodeFormat("999999")).toBe(true);
      expect(validateTotpCodeFormat(" 123456 ")).toBe(true); // Trimmable whitespace
    });

    it("rejects invalid TOTP codes with letters, symbols, or wrong length", () => {
      expect(validateTotpCodeFormat("")).toBe(false);
      expect(validateTotpCodeFormat("12345")).toBe(false); // 5 digits
      expect(validateTotpCodeFormat("1234567")).toBe(false); // 7 digits
      expect(validateTotpCodeFormat("12345a")).toBe(false); // Alphanumeric
      expect(validateTotpCodeFormat("abcdef")).toBe(false);
      expect(validateTotpCodeFormat("12 34 56")).toBe(false);
    });
  });

  describe("calculateTwoFactorLockout", () => {
    it("permits initial failed attempts up to threshold without lockout", () => {
      expect(calculateTwoFactorLockout(1)).toEqual({
        locked: false,
        retryAfterSeconds: 0,
      });
      expect(calculateTwoFactorLockout(4)).toEqual({
        locked: false,
        retryAfterSeconds: 0,
      });
    });

    it("triggers temporary failure lockout upon reaching maximum failed attempts", () => {
      // 5 failed 2FA verification attempts triggers 300s (5m) lockout
      const lockout = calculateTwoFactorLockout(5);
      expect(lockout.locked).toBe(true);
      expect(lockout.retryAfterSeconds).toBe(300);

      const lockoutHigher = calculateTwoFactorLockout(10);
      expect(lockoutHigher.locked).toBe(true);
      expect(lockoutHigher.retryAfterSeconds).toBe(300);
    });
  });

  describe("Server and Client plugin wiring", () => {
    it("wires twoFactor plugin into Better Auth server instance", () => {
      const serverSource = readFileSync(SERVER, "utf8");
      expect(serverSource).toContain("twoFactor");
      expect(serverSource).toContain("buildTwoFactorPluginOptions");
    });

    it("wires twoFactorClient plugin into Better Auth client instance", () => {
      const clientSource = readFileSync(CLIENT, "utf8");
      expect(clientSource).toContain("twoFactorClient");
    });
  });
});
