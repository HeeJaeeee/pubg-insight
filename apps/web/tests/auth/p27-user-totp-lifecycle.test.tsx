/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import { AccountManagementView } from "@/ui/auth/AccountManagementView";

afterEach(cleanup);

describe("P27 normal-user TOTP lifecycle controls", () => {
  it("requires the current password before starting enrollment", async () => {
    const onBeginTwoFactor = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        hasPasswordAuth
        onBeginTwoFactor={onBeginTwoFactor}
      />,
    );

    const password = screen.getByLabelText(/^2단계 인증 현재 비밀번호/);
    const enable = screen.getByRole("button", { name: "2단계 인증 활성화" });

    expect((enable as HTMLButtonElement).disabled).toBe(true);
    await user.type(password, "Current-passphrase-2026");
    expect((enable as HTMLButtonElement).disabled).toBe(false);
    await user.click(enable);

    expect(onBeginTwoFactor).toHaveBeenCalledWith("Current-passphrase-2026");
  });

  it("shows the one-time setup URI and verifies a six-digit enrollment code", async () => {
    const onVerifyTwoFactor = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        hasPasswordAuth
        twoFactorSetupUri="otpauth://totp/PUBG%20Insight:user@example.com?secret=TESTSECRET"
        onVerifyTwoFactor={onVerifyTwoFactor}
      />,
    );

    const setupUri = screen.getByLabelText("인증 앱 등록 주소") as HTMLInputElement;
    expect(setupUri.readOnly).toBe(true);
    expect(setupUri.value).toContain("otpauth://totp/");

    const code = screen.getByLabelText(/^설정 확인 코드/);
    const verify = screen.getByRole("button", { name: "2단계 인증 설정 확인" });
    expect((verify as HTMLButtonElement).disabled).toBe(true);

    await user.type(code, "123456");
    expect((verify as HTMLButtonElement).disabled).toBe(false);
    await user.click(verify);

    expect(onVerifyTwoFactor).toHaveBeenCalledWith("123456");
  });

  it("requires the current password and calls the real disable action for an enabled account", async () => {
    const onDisableTwoFactor = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled
        hasPasswordAuth
        onDisableTwoFactor={onDisableTwoFactor}
      />,
    );

    const password = screen.getByLabelText(/^2단계 인증 현재 비밀번호/);
    await user.type(password, "Current-passphrase-2026");
    await user.click(
      screen.getByRole("button", { name: "2단계 인증 비활성화" }),
    );

    expect(onDisableTwoFactor).toHaveBeenCalledWith("Current-passphrase-2026");
  });

  it("does not pretend TOTP can be managed when no password authentication method exists", () => {
    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled={false}
        hasPasswordAuth={false}
      />,
    );

    expect(
      screen.getByText("2단계 인증 설정에는 비밀번호 로그인 방법이 필요합니다."),
    ).toBeDefined();
    expect(
      screen.queryByRole("button", { name: "2단계 인증 활성화" }),
    ).toBeNull();
  });
});
