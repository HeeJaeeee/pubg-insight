/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import { AccountManagementView } from "@/ui/auth/AccountManagementView";

afterEach(cleanup);

describe("P27 session lifecycle Account controls", () => {
  it("exposes explicit logout for the current session and keeps per-other-session revoke separate", async () => {
    const onSignOut = vi.fn();
    const onRevokeSession = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[
          {
            id: "current-session",
            userAgent: "Current Browser",
            ipAddress: "127.0.0.1",
            isCurrent: true,
          },
          {
            id: "other-session",
            userAgent: "Other Browser",
            ipAddress: "127.0.0.2",
            isCurrent: false,
          },
        ]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        onSignOut={onSignOut}
        onRevokeSession={onRevokeSession}
      />,
    );

    const logout = screen.getByRole("button", { name: "로그아웃" });
    await user.click(logout);
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(onRevokeSession).not.toHaveBeenCalled();

    const revoke = screen.getByRole("button", {
      name: "세션 해제 (Other Browser)",
    });
    await user.click(revoke);
    expect(onRevokeSession).toHaveBeenCalledWith("other-session");
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("does not offer current-session logout when no current session is represented", () => {
    render(
      <AccountManagementView
        sessions={[
          {
            id: "other-session",
            userAgent: "Other Browser",
            isCurrent: false,
          },
        ]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        onSignOut={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "로그아웃" })).toBeNull();
  });
});
