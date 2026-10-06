import { createAccessControl } from "better-auth/plugins/access";
import { adminAc } from "better-auth/plugins/admin/access";

export interface AdminUserSubject {
  id?: string;
  email?: string;
  role?: string;
  twoFactorEnabled?: boolean;
}

const ac = createAccessControl(adminAc.statements);

const userRole = ac.newRole({});

const adminRole = ac.newRole({
  // "delete": remove a member (their app data is removed by the user.delete database hook)
  user: ["get", "list", "ban", "set-role", "update", "delete"],
  session: ["list", "revoke"],
});

export function getApprovedAdminStatements() {
  return {
    user: ["get", "list", "ban", "set-role", "update", "delete"] as const,
    session: ["list", "revoke"] as const,
  };
}

/**
 * Evaluates whether impersonation is allowed.
 * Security Invariant: Impersonation permissions/endpoints/UI are strictly prohibited for all roles.
 */
export function canImpersonate(_role?: string): boolean {
  return false;
}

/**
 * Mandatory admin-TOTP policy gate.
 * Security Invariant: Admin account without active 2FA may not enter or perform admin actions.
 */
export function isAdminActionPermitted(user: AdminUserSubject): boolean {
  if (user.role?.toLowerCase() !== "admin") {
    return false;
  }
  return Boolean(user.twoFactorEnabled);
}

export function assertAdminAccess(user: AdminUserSubject): void {
  if (user.role?.toLowerCase() !== "admin") {
    throw new Error("Access denied: action requires admin role");
  }
  if (!user.twoFactorEnabled) {
    throw new Error("Access denied: admin accounts require active two-factor authentication");
  }
}

export function buildAdminPluginOptions(
  _environment: string = process.env.APP_ENV ?? "local",
) {
  return {
    defaultRole: "user" as const,
    adminRoles: ["admin"] as ("admin")[],
    roles: {
      user: userRole,
      admin: adminRole,
    },
  };
}
