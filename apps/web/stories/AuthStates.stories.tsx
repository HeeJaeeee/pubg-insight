import type { Meta, StoryFn } from "@storybook/nextjs-vite";

import {
  SignInView,
  SignUpView,
  ResetPasswordView,
  AccountManagementView,
  type SessionItem,
  type LinkedAccountItem,
} from "../src/ui";

const meta: Meta = {
  title: "Auth/States",
  parameters: {
    docs: {
      description: {
        component:
          "Deterministic Dark/Light auth and account states. Every scene uses fixed fixture-like props; no timers, network, randomness, or fake progress.",
      },
    },
  },
};

export default meta;

const FIXTURE_SESSIONS: SessionItem[] = [
  {
    id: "sess-desktop-current",
    userAgent: "Chrome 134 (Windows 11)",
    ipAddress: "127.0.0.1",
    isCurrent: true,
  },
  {
    id: "sess-mobile-secondary",
    userAgent: "Safari 18 (iOS 18)",
    ipAddress: "192.168.1.100",
    isCurrent: false,
  },
];

const FIXTURE_LINKED_ACCOUNTS: LinkedAccountItem[] = [
  {
    provider: "google",
    email: "pubg.player@gmail.com",
    connected: true,
    accountId: "google-10928374",
  },
  {
    provider: "discord",
    email: null,
    connected: false,
  },
];

const FIXTURE_BACKUP_CODES = [
  "A8F3-9K2L",
  "B4M7-1X9Q",
  "C2P5-8T4W",
  "D9R1-6Y3E",
  "E5V8-2Z7U",
  "F1X4-7A0I",
  "G6Z2-5D8O",
  "H3B9-4F1S",
  "I7C0-3G6T",
  "J0D6-9H2V",
];

export const SignInDefault: StoryFn = () => <SignInView />;

export const SignInError: StoryFn = () => (
  <SignInView errorMessage="이메일 또는 비밀번호가 올바르지 않습니다." />
);

export const SignInTwoFactorChallenge: StoryFn = () => (
  <SignInView isTwoFactorRequired={true} />
);

export const SignUpDefault: StoryFn = () => <SignUpView />;

export const SignUpVerificationPending: StoryFn = () => (
  <SignUpView
    isVerificationPending={true}
    submittedEmail="pubg.player@gmail.com"
  />
);

export const ResetPasswordRequest: StoryFn = () => (
  <ResetPasswordView mode="request" />
);

export const ResetPasswordRequested: StoryFn = () => (
  <ResetPasswordView mode="requested" />
);

export const ResetPasswordExpired: StoryFn = () => (
  <ResetPasswordView mode="expired" />
);

export const ResetPasswordConfirm: StoryFn = () => (
  <ResetPasswordView mode="confirm" />
);

export const AccountManagementDefault: StoryFn = () => (
  <AccountManagementView
    sessions={FIXTURE_SESSIONS}
    linkedAccounts={FIXTURE_LINKED_ACCOUNTS}
    twoFactorEnabled={false}
    role="user"
  />
);

export const AccountManagementTwoFactor: StoryFn = () => (
  <AccountManagementView
    sessions={FIXTURE_SESSIONS}
    linkedAccounts={FIXTURE_LINKED_ACCOUNTS}
    twoFactorEnabled={true}
    backupCodes={FIXTURE_BACKUP_CODES}
    role="user"
  />
);

export const AccountManagementAdmin: StoryFn = () => (
  <AccountManagementView
    sessions={FIXTURE_SESSIONS}
    linkedAccounts={FIXTURE_LINKED_ACCOUNTS}
    twoFactorEnabled={false}
    role="admin"
  />
);
