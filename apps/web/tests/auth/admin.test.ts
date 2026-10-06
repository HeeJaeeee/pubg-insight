import { describe, expect, it } from "vitest";

import {
  assertAdminAccess,
  buildAdminPluginOptions,
  canImpersonate,
  getApprovedAdminStatements,
  isAdminActionPermitted,
} from "../../src/auth/admin";

describe("Restricted admin baseline and mandatory admin-TOTP", () => {
  describe("Roles and permission boundaries", () => {
    it("restricts roles to exactly user and admin", () => {
      const options = buildAdminPluginOptions();
      expect(options.defaultRole).toBe("user");
      expect(options.adminRoles).toEqual(["admin"]);
      expect(Object.keys(options.roles).sort()).toEqual(["admin", "user"]);
    });

    it("explicitly grants only approved management statements to admin", () => {
      const statements = getApprovedAdminStatements();
      expect(statements.user).toContain("get");
      expect(statements.user).toContain("list");
      expect(statements.user).toContain("ban");
      expect(statements.session).toContain("list");
      expect(statements.session).toContain("revoke");
    });

    it("strictly prohibits impersonation permissions for all roles", () => {
      // Security Invariant: Impersonation permissions/endpoints/UI are prohibited
      const statements = getApprovedAdminStatements();
      expect(statements.user).not.toContain("impersonate");
      expect(statements.user).not.toContain("impersonate-admins");

      expect(canImpersonate("user")).toBe(false);
      expect(canImpersonate("admin")).toBe(false);
      expect(canImpersonate("superadmin")).toBe(false);
    });
  });

  describe("Mandatory admin-TOTP gate", () => {
    it("blocks admin access if two-factor authentication is not active", () => {
      // Security Invariant: admin account without active 2FA may not enter/admin-operate
      expect(
        isAdminActionPermitted({
          role: "admin",
          twoFactorEnabled: false,
        }),
      ).toBe(false);

      expect(() =>
        assertAdminAccess({
          id: "admin-1",
          email: "admin@example.com",
          role: "admin",
          twoFactorEnabled: false,
        }),
      ).toThrow(/admin accounts require active two-factor authentication/i);
    });

    it("allows admin operations only when role is admin and two-factor is active", () => {
      expect(
        isAdminActionPermitted({
          role: "admin",
          twoFactorEnabled: true,
        }),
      ).toBe(true);

      expect(() =>
        assertAdminAccess({
          id: "admin-1",
          email: "admin@example.com",
          role: "admin",
          twoFactorEnabled: true,
        }),
      ).not.toThrow();
    });

    it("blocks non-admin users from admin actions even if 2FA is enabled", () => {
      expect(
        isAdminActionPermitted({
          role: "user",
          twoFactorEnabled: true,
        }),
      ).toBe(false);

      expect(() =>
        assertAdminAccess({
          id: "user-1",
          email: "user@example.com",
          role: "user",
          twoFactorEnabled: true,
        }),
      ).toThrow(/requires admin role/i);
    });
  });

  describe("Production safety invariants", () => {
    it("strictly prohibits auto-creating a test admin in production", () => {
      const options = buildAdminPluginOptions("production");
      expect(options.defaultRole).toBe("user");
      // Must not auto-seed or expose a test admin in production
      expect((options as Record<string, unknown>).testAdmin).toBeUndefined();
      expect((options as Record<string, unknown>).autoCreateAdmin).toBeUndefined();
    });
  });
});
