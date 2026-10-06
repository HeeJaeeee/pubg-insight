/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import { AccountManagementView } from "@/ui/auth/AccountManagementView";

afterEach(cleanup);

const managedUsers = [
  {
    id: "user-1",
    name: "Normal User",
    email: "user1@example.test",
    role: "user",
    twoFactorEnabled: false,
  },
  {
    id: "admin-2",
    name: "Second Admin",
    email: "admin2@example.test",
    role: "admin",
    twoFactorEnabled: true,
  },
];

describe("P27 restricted admin management", () => {
  it("has no admin management surface or impersonation affordance for a normal user", () => {
    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        role="user"
        adminUsers={managedUsers}
      />,
    );

    expect(screen.queryByRole("heading", { name: "사용자 관리" })).toBeNull();
    expect(screen.queryByRole("button", { name: /사칭|impersonat/i })).toBeNull();
  });

  it("keeps a no-TOTP admin at the mandatory enrollment warning without management actions", () => {
    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        role="admin"
        adminUsers={managedUsers}
      />,
    );

    expect(screen.getByRole("heading", { name: "관리자 설정" })).toBeDefined();
    expect(screen.queryByRole("heading", { name: "사용자 관리" })).toBeNull();
  });

  it("shows the user list only to an active-TOTP admin and performs approved role changes", async () => {
    const onAdminSetRole = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled
        role="admin"
        adminUsers={managedUsers}
        onAdminSetRole={onAdminSetRole}
      />,
    );

    expect(screen.getByRole("heading", { name: "사용자 관리" })).toBeDefined();
    expect(screen.getByText("user1@example.test")).toBeDefined();
    expect(screen.getByText("admin2@example.test")).toBeDefined();

    await user.click(
      screen.getByRole("button", {
        name: "user1@example.test 관리자로 지정",
      }),
    );
    expect(onAdminSetRole).toHaveBeenCalledWith("user-1", "admin");

    await user.click(
      screen.getByRole("button", {
        name: "admin2@example.test 일반 사용자로 지정",
      }),
    );
    expect(onAdminSetRole).toHaveBeenCalledWith("admin-2", "user");

    expect(screen.queryByRole("button", { name: /사칭|impersonat/i })).toBeNull();
  });

  it("wires the Account page to Better Auth listUsers and setRole, never impersonateUser", () => {
    const source = readFileSync("src/app/[locale]/account/page.tsx", "utf8");

    expect(source).toContain("authClient.admin.listUsers");
    expect(source).toContain("authClient.admin.setRole");
    expect(source).not.toContain("authClient.admin.impersonateUser");
  });
});
