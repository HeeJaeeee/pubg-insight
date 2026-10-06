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

describe("P27 transactional account deletion and app cleanup", () => {
  it("wires the Better Auth delete lifecycle to the real app-owned database cleanup before identity deletion", () => {
    const serverSource = readFileSync("src/auth/server.ts", "utf8");
    const lifecycleSource = readFileSync(
      "src/auth/account-lifecycle.ts",
      "utf8",
    );

    expect(serverSource).toContain("registerAppAccountDatabaseCleanup");
    expect(serverSource).toContain("beforeDelete");
    expect(serverSource).toContain("AppAccountCleanup.request(user.id)");

    expect(lifecycleSource).toContain('DELETE FROM app.saved_comparisons');
    expect(lifecycleSource).toContain('DELETE FROM app.recent_player_searches');
    expect(lifecycleSource).toContain('DELETE FROM app.player_favorites');
    expect(lifecycleSource).toContain('DELETE FROM app.account_preferences');
    expect(lifecycleSource).toContain('query("BEGIN")');
    expect(lifecycleSource).toContain('query("COMMIT")');
    expect(lifecycleSource).toContain('query("ROLLBACK")');
  });

  it("requires the actual password for a credential account", async () => {
    const onDeleteAccount = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        hasPasswordAuth
        onDeleteAccount={onDeleteAccount}
      />,
    );

    expect(screen.getByLabelText(/^비밀번호 확인/)).toBeDefined();
    const action = screen.getByRole("button", { name: "계정 영구 삭제" });
    expect((action as HTMLButtonElement).disabled).toBe(true);

    await user.type(screen.getByLabelText(/^비밀번호 확인/), "Current-passphrase-2026");
    await user.click(action);

    expect(onDeleteAccount).toHaveBeenCalledWith("Current-passphrase-2026");
  });

  it("uses explicit destructive confirmation instead of a fake password for an OAuth-only account", async () => {
    const onDeleteAccount = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[
          { provider: "google", connected: true, accountId: "oauth-account" },
        ]}
        twoFactorEnabled={false}
        hasPasswordAuth={false}
        onDeleteAccount={onDeleteAccount}
      />,
    );

    expect(screen.queryByLabelText(/^비밀번호 확인/)).toBeNull();
    expect(
      screen.getByText(/소셜 로그인 전용 계정은 현재 로그인 세션을 확인한 뒤 삭제합니다/),
    ).toBeDefined();

    const confirmation = screen.getByLabelText(/^삭제 확인/);
    const action = screen.getByRole("button", { name: "계정 영구 삭제" });
    expect((action as HTMLButtonElement).disabled).toBe(true);

    await user.type(confirmation, "삭제");
    await user.click(action);

    expect(onDeleteAccount).toHaveBeenCalledWith(undefined);
  });

  it("surfaces account deletion errors without pretending deletion succeeded", () => {
    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        hasPasswordAuth
        deleteError="현재 비밀번호를 확인하고 다시 시도해 주세요."
      />,
    );

    expect(
      screen.getByText("현재 비밀번호를 확인하고 다시 시도해 주세요."),
    ).toBeDefined();
  });
});
