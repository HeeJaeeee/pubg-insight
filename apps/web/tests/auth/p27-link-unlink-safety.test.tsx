/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import { AccountManagementView } from "@/ui/auth/AccountManagementView";

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

afterEach(cleanup);

describe("P27 explicit social link/unlink safety", () => {
  it("wires the real Better Auth account list through canUnlinkAccount before unlinkAccount", () => {
    const accountPage = source("src/v2/scenes/account/AccountScene.tsx");

    expect(accountPage).toContain("canUnlinkAccount");
    expect(accountPage).toMatch(/providerId\s*===\s*["']credential["']/);
    expect(accountPage).toContain("authClient.listAccounts()");
    expect(accountPage).toMatch(/canUnlinkAccount[\s\S]*authClient\.unlinkAccount/);
  });

  it("renders a final-authentication-method social account as non-unlinkable with a user-facing reason", async () => {
    const onUnlinkProvider = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[
          {
            provider: "google",
            email: "player@example.com",
            connected: true,
            canUnlink: false,
          },
          {
            provider: "discord",
            email: null,
            connected: false,
          },
        ]}
        twoFactorEnabled={false}
        onUnlinkProvider={onUnlinkProvider}
      />,
    );

    const unlink = screen.getByRole("button", { name: "Google 연동 해제" });
    expect((unlink as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByText("다른 로그인 방법을 먼저 연결해야 해제할 수 있습니다."),
    ).toBeDefined();

    await user.click(unlink);
    expect(onUnlinkProvider).not.toHaveBeenCalled();
  });

  it("keeps an unlink action available when another authentication method remains", async () => {
    const onUnlinkProvider = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[
          {
            provider: "google",
            email: "player@example.com",
            connected: true,
            canUnlink: true,
          },
          {
            provider: "discord",
            email: "player@example.com",
            connected: true,
            canUnlink: true,
          },
        ]}
        twoFactorEnabled={false}
        onUnlinkProvider={onUnlinkProvider}
      />,
    );

    const unlink = screen.getByRole("button", { name: "Google 연동 해제" });
    expect((unlink as HTMLButtonElement).disabled).toBe(false);
    await user.click(unlink);
    expect(onUnlinkProvider).toHaveBeenCalledWith("google");
  });
});
