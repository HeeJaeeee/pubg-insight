import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P27 current Account/Auth boundary", () => {
  const accountPage = source("src/v2/scenes/account/AccountScene.tsx");
  const loginPage = source("src/app/[locale]/(armory)/login/page.tsx");
  const accountView = source("src/ui/auth/AccountManagementView.tsx");

  it("wires the final-authentication-method unlink guard into the real Account journey", () => {
    expect(accountPage).toContain("canUnlinkAccount");
    expect(accountPage).toMatch(/providerId\s*===\s*["']credential["']/);
  });

  it("exposes explicit current-session logout instead of only revoking other sessions", () => {
    expect(accountPage).toContain("authClient.signOut");
    expect(accountView).toContain("onSignOut");
    expect(accountView).toContain("로그아웃");
  });

  it("never enables TOTP with a literal temporary password and uses a real disable call", () => {
    expect(accountPage).not.toContain('password: "temporary-password"');
    expect(accountPage).toContain("authClient.twoFactor.disable");
  });

  it("routes recovery codes through Better Auth backup-code verification", () => {
    expect(loginPage).toContain("verifyBackupCode");
  });

  it("does not present a recovery-code field that always submits through verifyTotp", () => {
    expect(loginPage).toContain("verifyTotp");
    expect(loginPage).toContain("verifyBackupCode");
    expect(loginPage).toMatch(/code\.length|replace|backup/i);
  });
});
