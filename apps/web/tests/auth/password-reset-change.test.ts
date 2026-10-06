import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { applyAuthRequestPolicy } from "../../src/auth/request-policy";

const WEB_ROOT = join(__dirname, "..", "..");
const SERVER = join(WEB_ROOT, "src", "auth", "server.ts");

describe("password reset/change security defaults", () => {
  it("makes reset-token expiry explicit rather than relying on an upstream default", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).toContain("resetPasswordTokenExpiresIn: 3600");
    expect(source).toContain("revokeSessionsOnPasswordReset: true");
  });

  it("defaults change-password to revoking other sessions", () => {
    expect(
      applyAuthRequestPolicy("/api/auth/change-password", {
        currentPassword: "old passphrase",
        newPassword: "new passphrase",
      }),
    ).toEqual({
      currentPassword: "old passphrase",
      newPassword: "new passphrase",
      revokeOtherSessions: true,
    });
  });

  it("preserves an explicit user choice and does not mutate unrelated auth bodies", () => {
    const explicitFalse = {
      currentPassword: "old passphrase",
      newPassword: "new passphrase",
      revokeOtherSessions: false,
    };
    expect(applyAuthRequestPolicy("/api/auth/change-password", explicitFalse)).toEqual(explicitFalse);

    const signin = { email: "user@example.test", password: "passphrase" };
    expect(applyAuthRequestPolicy("/api/auth/sign-in/email", signin)).toBe(signin);
  });
});
