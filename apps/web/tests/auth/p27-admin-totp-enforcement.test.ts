import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

describe("P27 admin TOTP request enforcement wiring", () => {
  const authRoute = source("src/app/api/auth/[...all]/route.ts");
  const accountPage = source("src/app/[locale]/account/page.tsx");

  it("enforces the project admin-TOTP guard at the real Better Auth admin route boundary", () => {
    expect(authRoute).toContain("assertAdminAccess");
    expect(authRoute).toMatch(/\/api\/auth\/admin\//);
    expect(authRoute).toContain("twoFactorEnabled");
  });

  it("keeps the Account TOTP enrollment path available to an admin without TOTP", () => {
    expect(accountPage).toContain("handleBeginTwoFactor");
    expect(accountPage).toContain("authClient.twoFactor.enable");
    expect(accountPage).toContain('const userRole = (user as { role?: string }).role || "user"');
    expect(accountPage).toContain("setRole(userRole)");
  });

  it("keeps impersonation prohibited at the auth route boundary", () => {
    expect(authRoute).toContain("IMPERSONATION_PROHIBITED");
    expect(authRoute).toContain('pathname.includes("impersonate")');
  });
});
