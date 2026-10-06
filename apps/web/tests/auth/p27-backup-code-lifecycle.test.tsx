/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";

import { AccountManagementView, SignInView } from "@/ui/auth";

afterEach(cleanup);

describe("P27 backup-code lifecycle UI", () => {
  it("routes an explicit recovery-code challenge to the backup-code callback", async () => {
    const onVerifyTotp = vi.fn();
    const onVerifyBackupCode = vi.fn();
    const user = userEvent.setup();

    render(
      <SignInView
        isTwoFactorRequired
        onVerifyTotp={onVerifyTotp}
        onVerifyBackupCode={onVerifyBackupCode}
      />,
    );

    await user.click(screen.getByRole("button", { name: "복구 코드 사용" }));
    const code = screen.getByLabelText(/^복구 코드/);
    await user.type(code, "ABCDE-FGHIJ");
    await user.click(screen.getByRole("button", { name: "인증 확인" }));

    expect(onVerifyBackupCode).toHaveBeenCalledWith("ABCDE-FGHIJ");
    expect(onVerifyTotp).not.toHaveBeenCalled();
  });

  it("keeps the authenticator-code path numeric and separate", async () => {
    const onVerifyTotp = vi.fn();
    const onVerifyBackupCode = vi.fn();
    const user = userEvent.setup();

    render(
      <SignInView
        isTwoFactorRequired
        onVerifyTotp={onVerifyTotp}
        onVerifyBackupCode={onVerifyBackupCode}
      />,
    );

    const code = screen.getByLabelText(/^인증 코드/) as HTMLInputElement;
    expect(code.inputMode).toBe("numeric");
    expect(code.maxLength).toBe(6);

    await user.type(code, "123456");
    await user.click(screen.getByRole("button", { name: "인증 확인" }));

    expect(onVerifyTotp).toHaveBeenCalledWith("123456");
    expect(onVerifyBackupCode).not.toHaveBeenCalled();
  });

  it("requires the current password before regenerating backup codes", async () => {
    const onRegenerateBackupCodes = vi.fn();
    const user = userEvent.setup();

    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled
        hasPasswordAuth
        onRegenerateBackupCodes={onRegenerateBackupCodes}
      />,
    );

    const regenerate = screen.getByRole("button", { name: "복구 코드 다시 만들기" });
    expect((regenerate as HTMLButtonElement).disabled).toBe(true);

    await user.type(
      screen.getByLabelText(/^2단계 인증 현재 비밀번호/),
      "Current-passphrase-2026",
    );
    expect((regenerate as HTMLButtonElement).disabled).toBe(false);

    await user.click(regenerate);
    expect(onRegenerateBackupCodes).toHaveBeenCalledWith(
      "Current-passphrase-2026",
    );
  });

  it("presents generated backup codes as labeled one-time codes", () => {
    render(
      <AccountManagementView
        sessions={[]}
        linkedAccounts={[]}
        twoFactorEnabled
        hasPasswordAuth
        backupCodes={["ABCD123456", "EFGH789012"]}
      />,
    );

    expect(screen.getByLabelText("복구 코드 1").textContent).toBe("ABCD123456");
    expect(screen.getByLabelText("복구 코드 2").textContent).toBe("EFGH789012");
  });
});
