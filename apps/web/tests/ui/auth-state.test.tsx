/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SignInView,
  SignUpView,
  ResetPasswordView,
  AccountManagementView,
} from "../../src/ui/auth";

afterEach(() => cleanup());

describe("Auth and account UI state matrix & accessibility contract", () => {
  describe("SignInView", () => {
    it("renders credentials fields, autocomplete attributes, and login action", () => {
      render(<SignInView onSubmit={vi.fn()} onOAuth={vi.fn()} />);

      const emailInput = screen.getByLabelText(/이메일/i) as HTMLInputElement;
      expect(emailInput.type).toBe("email");
      expect(emailInput.autocomplete).toBe("email");
      expect(emailInput.required).toBe(true);

      const passwordInput = screen.getByLabelText(/비밀번호/i) as HTMLInputElement;
      expect(passwordInput.type).toBe("password");
      expect(passwordInput.autocomplete).toBe("current-password");
      expect(passwordInput.required).toBe(true);

      expect(screen.getByRole("button", { name: "로그인" })).not.toBeNull();
      expect(screen.getByRole("button", { name: "Google로 계속하기" })).not.toBeNull();
      expect(screen.getByRole("button", { name: "Discord로 계속하기" })).not.toBeNull();
      expect(screen.queryByRole("button", { name: "카카오톡으로 계속하기" })).toBeNull();
      // each provider button leads with its decorative logo
      const google = screen.getByRole("button", { name: "Google로 계속하기" });
      expect(google.querySelector('svg[data-provider-logo="google"][aria-hidden="true"]')).not.toBeNull();
    });

    it("shows Kakao only when the provider gate is enabled and dispatches the Kakao provider id", async () => {
      const onOAuth = vi.fn();
      const user = userEvent.setup();

      render(<SignInView onOAuth={onOAuth} kakaoEnabled />);

      const kakao = screen.getByRole("button", { name: "카카오톡으로 계속하기" });
      await user.click(kakao);
      expect(onOAuth).toHaveBeenCalledWith("kakao");
    });

    it("displays generic error message without account enumeration leakage", () => {
      render(
        <SignInView
          errorMessage="이메일 또는 비밀번호가 올바르지 않습니다."
          onSubmit={vi.fn()}
        />,
      );

      const status = screen.getByText("이메일 또는 비밀번호가 올바르지 않습니다.");
      expect(status.getAttribute("data-tone")).toBe("danger");
    });

    it("presents 2FA challenge when twoFactorRedirect is requested", async () => {
      const user = userEvent.setup();
      const onVerifyTotp = vi.fn();

      render(
        <SignInView
          isTwoFactorRequired
          onVerifyTotp={onVerifyTotp}
          onSubmit={vi.fn()}
        />,
      );

      expect(screen.getByText(/2단계 인증 코드/i)).not.toBeNull();
      const codeInput = screen.getByLabelText(/인증 코드/i) as HTMLInputElement;
      expect(codeInput.inputMode).toBe("numeric");
      expect(codeInput.maxLength).toBe(6); // TOTP and backup-code inputs are deliberately separate.

      await user.type(codeInput, "123456");
      await user.click(screen.getByRole("button", { name: "인증 확인" }));

      expect(onVerifyTotp).toHaveBeenCalledWith("123456");
    });
  });

  describe("SignUpView", () => {
    it("renders signup inputs with password policy helper text", () => {
      render(<SignUpView onSubmit={vi.fn()} />);

      expect(screen.getByLabelText(/이름/i)).not.toBeNull();
      expect(screen.getByLabelText(/이메일/i)).not.toBeNull();

      const passwordInput = screen.getByLabelText(/비밀번호/i) as HTMLInputElement;
      expect(passwordInput.type).toBe("password");
      expect(passwordInput.autocomplete).toBe("new-password");

      // Minimum 15 characters helper text per security contract
      expect(screen.getByText(/최소 15자/i)).not.toBeNull();
      expect(screen.getByRole("button", { name: "회원가입" })).not.toBeNull();
    });

    it("displays verification-pending state with email delivery confirmation", () => {
      render(
        <SignUpView
          isVerificationPending
          submittedEmail="user@example.com"
          onSubmit={vi.fn()}
        />,
      );

      const status = screen.getByText(/인증 메일이 발송되었습니다/i);
      expect(status.getAttribute("data-tone")).toBe("info");
      expect(screen.getByText(/user@example.com/i)).not.toBeNull();
    });
  });

  describe("ResetPasswordView", () => {
    it("handles request state with email submission", async () => {
      const onRequestReset = vi.fn();
      const user = userEvent.setup();

      render(<ResetPasswordView mode="request" onRequestReset={onRequestReset} />);

      const emailInput = screen.getByLabelText(/이메일/i);
      await user.type(emailInput, "player@example.com");
      await user.click(screen.getByRole("button", { name: "재설정 링크 받기" }));

      expect(onRequestReset).toHaveBeenCalledWith("player@example.com");
    });

    it("handles requested state with generic message avoiding enumeration", () => {
      render(<ResetPasswordView mode="requested" />);

      const status = screen.getByText(/이메일이 등록되어 있다면 재설정 링크가 전송되었습니다/i);
      expect(status.getAttribute("data-tone")).toBe("info");
    });

    it("handles expired or invalid reset token with recovery action", () => {
      const onRetry = vi.fn();
      render(<ResetPasswordView mode="expired" onRetry={onRetry} />);

      const alert = screen.getByRole("alert");
      expect(alert.textContent).toContain("유효하지 않거나 만료된 링크입니다.");
      expect(screen.getByRole("button", { name: "다시 요청" })).not.toBeNull();
    });

    it("handles confirm mode with new password input and reset button", async () => {
      const onResetPassword = vi.fn();
      const user = userEvent.setup();

      render(<ResetPasswordView mode="confirm" onResetPassword={onResetPassword} />);

      const newPassInput = screen.getByLabelText(/새 비밀번호/i);
      await user.type(newPassInput, "A-brand-new-passphrase-2026!");
      await user.click(screen.getByRole("button", { name: "비밀번호 재설정" }));

      expect(onResetPassword).toHaveBeenCalledWith("A-brand-new-passphrase-2026!");
    });
  });

  describe("AccountManagementView", () => {
    const mockSessions = [
      { id: "sess-1", userAgent: "Chrome Windows", ipAddress: "127.0.0.1", isCurrent: true },
      { id: "sess-2", userAgent: "Firefox macOS", ipAddress: "192.168.1.1", isCurrent: false },
    ];

    const mockLinkedAccounts = [
      { provider: "google", email: "player@gmail.com", connected: true },
      { provider: "discord", email: null, connected: false },
      { provider: "kakao", email: null, connected: false },
    ];

    it("renders active sessions and revoking other sessions action", async () => {
      const onRevokeSession = vi.fn();
      const onRevokeOtherSessions = vi.fn();
      const user = userEvent.setup();

      render(
        <AccountManagementView
          sessions={mockSessions}
          linkedAccounts={mockLinkedAccounts}
          twoFactorEnabled={false}
          role="user"
          onRevokeSession={onRevokeSession}
          onRevokeOtherSessions={onRevokeOtherSessions}
        />,
      );

      expect(screen.getByText("Chrome Windows")).not.toBeNull();
      expect(screen.getByText(/현재 세션/i)).not.toBeNull();
      expect(screen.getByText("Firefox macOS")).not.toBeNull();

      const revokeOtherBtn = screen.getByRole("button", { name: "다른 세션 모두 로그아웃" });
      await user.click(revokeOtherBtn);
      expect(onRevokeOtherSessions).toHaveBeenCalledTimes(1);

      const revokeSess2Btn = screen.getByRole("button", { name: "세션 해제 (Firefox macOS)" });
      await user.click(revokeSess2Btn);
      expect(onRevokeSession).toHaveBeenCalledWith("sess-2");
    });

    it("renders linked accounts with connect and disconnect actions", async () => {
      const onLinkProvider = vi.fn();
      const onUnlinkProvider = vi.fn();
      const user = userEvent.setup();

      render(
        <AccountManagementView
          sessions={mockSessions}
          linkedAccounts={mockLinkedAccounts}
          twoFactorEnabled={false}
          role="user"
          onLinkProvider={onLinkProvider}
          onUnlinkProvider={onUnlinkProvider}
        />,
      );

      expect(screen.getByText(/player@gmail.com/i)).not.toBeNull();
      const disconnectGoogle = screen.getByRole("button", { name: "Google 연동 해제" });
      await user.click(disconnectGoogle);
      expect(onUnlinkProvider).toHaveBeenCalledWith("google");

      const connectDiscord = screen.getByRole("button", { name: "Discord 연동" });
      await user.click(connectDiscord);
      expect(onLinkProvider).toHaveBeenCalledWith("discord");

      const connectKakao = screen.getByRole("button", { name: "Kakao 연동" });
      await user.click(connectKakao);
      expect(onLinkProvider).toHaveBeenCalledWith("kakao");
    });

    it("renders two-factor authentication configuration and backup codes", () => {
      render(
        <AccountManagementView
          sessions={mockSessions}
          linkedAccounts={mockLinkedAccounts}
          twoFactorEnabled={true}
          backupCodes={["code-111", "code-222"]}
          role="user"
        />,
      );

      expect(screen.getByText(/2단계 인증 활성화됨/i)).not.toBeNull();
      expect(screen.getByText("code-111")).not.toBeNull();
      expect(screen.getByText("code-222")).not.toBeNull();
      expect(screen.getByRole("button", { name: "2단계 인증 비활성화" })).not.toBeNull();
    });

    it("renders account deletion section with password confirmation", async () => {
      const onDeleteAccount = vi.fn();
      const user = userEvent.setup();

      render(
        <AccountManagementView
          sessions={mockSessions}
          linkedAccounts={mockLinkedAccounts}
          twoFactorEnabled={false}
          role="user"
          onDeleteAccount={onDeleteAccount}
        />,
      );

      expect(screen.getByRole("heading", { name: /계정 삭제/i })).not.toBeNull();
      const confirmInput = screen.getByLabelText(/비밀번호 확인/i);
      await user.type(confirmInput, "MySuperPassphrase12345");
      await user.click(screen.getByRole("button", { name: "계정 영구 삭제" }));

      expect(onDeleteAccount).toHaveBeenCalledWith("MySuperPassphrase12345");
    });

    it("renders admin management section with mandatory TOTP alert when user is admin", () => {
      render(
        <AccountManagementView
          sessions={mockSessions}
          linkedAccounts={mockLinkedAccounts}
          twoFactorEnabled={false}
          role="admin"
        />,
      );

      expect(screen.getByRole("heading", { name: /관리자 설정/i })).not.toBeNull();
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toContain("관리자 계정은 2단계 인증이 필수입니다.");
    });
  });
});
