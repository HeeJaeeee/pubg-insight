"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useState } from "react";
import type { FormEvent } from "react";

import { Action, Field, Status, Surface } from "@/ui/primitives";
import styles from "@/ui/auth/auth.module.css";
import { ProviderLogo } from "@/ui/auth/ProviderLogo";

export interface SessionItem {
  id: string;
  userAgent?: string;
  ipAddress?: string;
  isCurrent?: boolean;
}

export interface LinkedAccountItem {
  provider: string;
  email?: string | null;
  connected: boolean;
  accountId?: string;
  canUnlink?: boolean;
}

export interface AdminManagedUserItem {
  id: string;
  name?: string | null;
  email: string;
  role: string;
  twoFactorEnabled?: boolean;
}

export interface AccountManagementViewProps {
  sessions: SessionItem[];
  linkedAccounts: LinkedAccountItem[];
  twoFactorEnabled: boolean;
  hasPasswordAuth?: boolean;
  twoFactorSetupUri?: string;
  twoFactorError?: string;
  backupCodes?: string[];
  role?: string;
  currentUserId?: string;
  adminUsers?: AdminManagedUserItem[];
  adminError?: string;
  onRevokeSession?: (sessionId: string) => void | Promise<void>;
  onRevokeOtherSessions?: () => void | Promise<void>;
  onSignOut?: () => void | Promise<void>;
  onLinkProvider?: (provider: string) => void | Promise<void>;
  onUnlinkProvider?: (provider: string) => void | Promise<void>;
  onBeginTwoFactor?: (password: string) => void | Promise<void>;
  onVerifyTwoFactor?: (code: string) => void | Promise<void>;
  onDisableTwoFactor?: (password: string) => void | Promise<void>;
  onRegenerateBackupCodes?: (password: string) => void | Promise<void>;
  onAdminSetRole?: (userId: string, role: "user" | "admin") => void | Promise<void>;
  onDeleteAccount?: (password?: string) => void | Promise<void>;
  deleteError?: string;
  isLoading?: boolean;
}

export function AccountManagementView({
  sessions,
  linkedAccounts,
  twoFactorEnabled,
  hasPasswordAuth = true,
  twoFactorSetupUri,
  twoFactorError,
  backupCodes = [],
  role = "user",
  currentUserId,
  adminUsers = [],
  adminError,
  onRevokeSession,
  onRevokeOtherSessions,
  onSignOut,
  onLinkProvider,
  onUnlinkProvider,
  onBeginTwoFactor,
  onVerifyTwoFactor,
  onDisableTwoFactor,
  onRegenerateBackupCodes,
  onAdminSetRole,
  onDeleteAccount,
  deleteError,
  isLoading = false,
}: AccountManagementViewProps) {
    const t = useTranslations();
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [twoFactorPassword, setTwoFactorPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");

  const handleDeleteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onDeleteAccount?.(hasPasswordAuth ? deletePassword : undefined);
  };

  const getProviderName = (provider: string) => {
    switch (provider.toLowerCase()) {
      case "google":
        return "Google";
      case "discord":
        return "Discord";
      case "kakao":
        return "Kakao";
      default:
        return provider;
    }
  };

  return (
    <div className={styles.authContainer} style={{ maxWidth: "640px" }}>
      {/* Admin Section if applicable */}
      {role === "admin" ? (
        <div style={{ marginBottom: "var(--space-6)" }}>
          <Surface title={t('관리자 설정')} level={2}>
            <div role="alert" style={{ marginBlock: "var(--space-3)" }}>
              <Status tone={twoFactorEnabled ? "positive" : "warning"}>
                {twoFactorEnabled
                  ? "관리자 2단계 인증이 활성화되어 있습니다."
                  : "관리자 계정은 2단계 인증이 필수입니다. 관리자 전용 기능을 사용하려면 먼저 2단계 인증을 활성화하세요."}
              </Status>
            </div>
            <p className={styles.helperText}>
              관리자 계정은 권한 남용 방지를 위해 사용자 사칭 기능을 사용할 수 없습니다.
            </p>
          </Surface>

          {twoFactorEnabled ? (
            <div style={{ marginBlockStart: "var(--space-4)" }}>
              <Surface title={t('사용자 관리')} level={2}>
                <p className={styles.helperText}>
                  등록된 사용자를 확인하고 승인된 역할 변경만 수행할 수 있습니다.
                </p>
                {adminError ? (
                  <div style={{ marginBlock: "var(--space-3)" }}>
                    <Status tone="danger">{adminError}</Status>
                  </div>
                ) : null}
                <div className={styles.sessionList}>
                  {adminUsers.length === 0 ? (
                    <Status tone="info">{t('표시할 사용자가 없습니다.')}</Status>
                  ) : (
                    adminUsers.map((managedUser) => {

                      const isCurrentUser = managedUser.id === currentUserId;
                      const isAdmin = managedUser.role === "admin";
                      const nextRole: "user" | "admin" = isAdmin ? "user" : "admin";
                      const actionLabel = isAdmin ? "일반 사용자로 지정" : "관리자로 지정";

                      return (
                        <div key={managedUser.id} className={styles.sessionItem}>
                          <div className={styles.sessionInfo}>
                            <strong>{managedUser.name || managedUser.email}</strong>
                            <span className={styles.helperText}>{managedUser.email}</span>
                            <span className={styles.sessionBadge}>
                              {isAdmin ? t('관리자') : "사용자"}
                              {isAdmin && managedUser.twoFactorEnabled ? " · 2단계 인증" : ""}
                            </span>
                          </div>
                          {isCurrentUser ? (
                            <span className={styles.sessionBadge}>{t('현재 계정')}</span>
                          ) : onAdminSetRole ? (
                            <Action
                              label={`${managedUser.email} ${actionLabel}`}
                              tone="default"
                              onClick={() => onAdminSetRole(managedUser.id, nextRole)}
                              isDisabled={isLoading}
                            />
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </Surface>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Active Sessions Section */}
      <Surface title={t('로그인된 세션')} level={2}>
        <div className={styles.sectionHeader}>
          <p className={styles.helperText}>{t('현재 계정에 로그인된 기기 및 브라우저 목록입니다.')}</p>
          {onRevokeOtherSessions ? (
            <Action
              label={t('다른 세션 모두 로그아웃')}
              tone="default"
              onClick={onRevokeOtherSessions}
              isDisabled={isLoading || sessions.length <= 1}
            />
          ) : null}
        </div>

        <div className={styles.sessionList}>
          {sessions.map((sess) => {

            const deviceName = sess.userAgent || `세션 ${sess.id}`;
            return (
              <div
                key={sess.id}
                className={`${styles.sessionItem} ${sess.isCurrent ? styles.sessionItemCurrent : ""}`}
              >
                <div className={styles.sessionInfo}>
                  <strong>{deviceName}</strong>
                  <span className={styles.helperText}>
                    {sess.ipAddress ? `IP: ${sess.ipAddress}` : "위치 정보 없음"}
                  </span>
                  {sess.isCurrent ? (
                    <span className={styles.sessionBadge}>{t('현재 세션')}</span>
                  ) : null}
                </div>

                {sess.isCurrent && onSignOut ? (
                  <Action
                    label={t('로그아웃')}
                    tone="default"
                    onClick={onSignOut}
                    isDisabled={isLoading}
                  />
                ) : !sess.isCurrent && onRevokeSession ? (
                  <Action
                    label={`세션 해제 (${deviceName})`}
                    tone="default"
                    onClick={() => onRevokeSession(sess.id)}
                    isDisabled={isLoading}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </Surface>

      {/* Linked Accounts Section */}
      <div className={styles.accountSection}>
        <Surface title={t('연동된 계정')} level={2}>
          <p className={styles.helperText}>{t('소셜 로그인 서비스 연동 관리입니다.')}</p>

          <div className={styles.providerList}>
            {linkedAccounts.map((item) => {
              const providerLabel = getProviderName(item.provider);
              const unlinkBlocked = item.connected && item.canUnlink === false;
              return (
                <div key={item.provider} className={styles.providerItem}>
                  <div className={styles.sessionInfo}>
                    <strong style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      {item.provider === "google" || item.provider === "discord" || item.provider === "kakao" ? (
                        <ProviderLogo provider={item.provider} />
                      ) : null}
                      {providerLabel}
                    </strong>
                    <span className={styles.helperText}>
                      {item.connected
                        ? item.email
                          ? `${item.email} (연동됨)`
                          : "연동됨"
                        : "연동되지 않음"}
                    </span>
                    {unlinkBlocked ? (
                      <span className={styles.helperText}>
                        다른 로그인 방법을 먼저 연결해야 해제할 수 있습니다.
                      </span>
                    ) : null}
                  </div>

                  {item.connected ? (
                    <Action
                      label={`${providerLabel} 연동 해제`}
                      tone="default"
                      onClick={() => onUnlinkProvider?.(item.provider)}
                      isDisabled={isLoading || unlinkBlocked}
                    />
                  ) : (
                    <Action
                      label={`${providerLabel} 연동`}
                      tone="primary"
                      onClick={() => onLinkProvider?.(item.provider)}
                      isDisabled={isLoading}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </Surface>
      </div>

      {/* Two-Factor Authentication Section */}
      <div className={styles.accountSection}>
        <Surface title={t('2단계 인증 (TOTP)')} level={2}>
          <p className={styles.helperText}>
            Google OTP 등의 인증 앱을 사용하여 계정 보안을 강화합니다.
          </p>

          <div style={{ marginBlock: "var(--space-3)" }}>
            <Status tone={twoFactorEnabled ? "positive" : "info"}>
              {twoFactorEnabled
                ? "2단계 인증 활성화됨"
                : twoFactorSetupUri
                  ? "인증 앱 등록 후 6자리 코드를 확인해 주세요."
                  : "2단계 인증이 설정되지 않았습니다."}
            </Status>
          </div>

          {twoFactorError ? (
            <div style={{ marginBlockEnd: "var(--space-3)" }}>
              <Status tone="danger">{twoFactorError}</Status>
            </div>
          ) : null}

          {!hasPasswordAuth && !twoFactorSetupUri ? (
            <p className={styles.helperText}>
              2단계 인증 설정에는 비밀번호 로그인 방법이 필요합니다.
            </p>
          ) : twoFactorSetupUri ? (
            <div className={styles.authForm}>
              <Field
                label={t('인증 앱 등록 주소')}
                inputID="two-factor-setup-uri"
                description={t('인증 앱에 한 번만 등록한 뒤 아래 6자리 코드로 설정을 확인하세요.')}
                descriptionID="two-factor-setup-uri-help"
              >
                <input
                  id="two-factor-setup-uri"
                  type="text"
                  value={twoFactorSetupUri}
                  readOnly
                  className={styles.authInput}
                  aria-describedby="two-factor-setup-uri-help"
                />
              </Field>
              <Field
                label={t('설정 확인 코드')}
                inputID="two-factor-setup-code"
                description={t('인증 앱에 표시된 6자리 숫자')}
                descriptionID="two-factor-setup-code-help"
                isRequired
              >
                <input
                  id="two-factor-setup-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={(event) =>
                    setTwoFactorCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className={styles.authInput}
                  aria-describedby="two-factor-setup-code-help"
                  required
                />
              </Field>
              <Action
                label={t('2단계 인증 설정 확인')}
                tone="primary"
                onClick={async () => {
                  await onVerifyTwoFactor?.(twoFactorCode);
                  setTwoFactorCode("");
                }}
                isLoading={isLoading}
                isDisabled={isLoading || twoFactorCode.length !== 6 || !onVerifyTwoFactor}
              />
            </div>
          ) : hasPasswordAuth ? (
            <div className={styles.authForm}>
              <Field
                label={t('2단계 인증 현재 비밀번호')}
                inputID="two-factor-current-password"
                description={
                  twoFactorEnabled
                    ? "2단계 인증을 비활성화하거나 복구 코드를 다시 만들려면 현재 비밀번호를 확인합니다."
                    : "2단계 인증 설정을 시작하려면 현재 비밀번호를 확인합니다."
                }
                descriptionID="two-factor-password-help"
                isRequired
              >
                <input
                  id="two-factor-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={twoFactorPassword}
                  onChange={(event) => setTwoFactorPassword(event.target.value)}
                  className={styles.authInput}
                  aria-describedby="two-factor-password-help"
                  required
                />
              </Field>
              <Action
                label={twoFactorEnabled ? "2단계 인증 비활성화" : "2단계 인증 활성화"}
                tone={twoFactorEnabled ? "danger" : "primary"}
                onClick={async () => {
                  if (twoFactorEnabled) {
                    await onDisableTwoFactor?.(twoFactorPassword);
                  } else {
                    await onBeginTwoFactor?.(twoFactorPassword);
                  }
                  setTwoFactorPassword("");
                }}
                isLoading={isLoading}
                isDisabled={
                  isLoading ||
                  !twoFactorPassword.trim() ||
                  (twoFactorEnabled ? !onDisableTwoFactor : !onBeginTwoFactor)
                }
              />
              {twoFactorEnabled ? (
                <Action
                  label={t('복구 코드 다시 만들기')}
                  tone="default"
                  onClick={async () => {
                    await onRegenerateBackupCodes?.(twoFactorPassword);
                    setTwoFactorPassword("");
                  }}
                  isLoading={isLoading}
                  isDisabled={
                    isLoading ||
                    !twoFactorPassword.trim() ||
                    !onRegenerateBackupCodes
                  }
                />
              ) : null}
            </div>
          ) : null}

          {twoFactorEnabled && backupCodes.length > 0 ? (
            <div style={{ marginBlockStart: "var(--space-3)" }}>
              <p className={styles.helperText}>
                인증 기기를 분실했을 때 사용할 수 있는 일회용 복구 코드입니다. 이 화면을 닫기 전에 안전한 곳에 보관하세요.
              </p>
              <div className={styles.backupCodesGrid}>
                {backupCodes.map((code, index) => (
                  <code
                    key={code}
                    className={styles.backupCode}
                    aria-label={`복구 코드 ${index + 1}`}
                  >
                    {code}
                  </code>
                ))}
              </div>
            </div>
          ) : null}
        </Surface>
      </div>

      {/* Account Deletion Section */}
      <div className={styles.dangerZone}>
        <Surface title={t('계정 삭제')} level={2}>
          <Status tone="danger">
            계정을 삭제하면 모든 개인 데이터와 분석 기록이 영구적으로 제거되며 복구할 수 없습니다.
          </Status>

          {deleteError ? (
            <div style={{ marginBlockStart: "var(--space-3)" }}>
              <Status tone="danger">{deleteError}</Status>
            </div>
          ) : null}

          <form onSubmit={handleDeleteSubmit} className={styles.authForm} style={{ marginBlockStart: "var(--space-4)" }}>
            {hasPasswordAuth ? (
              <Field
                label={t('비밀번호 확인')}
                inputID="delete-account-password"
                description={t('본인 확인을 위해 현재 비밀번호를 입력해 주세요.')}
                descriptionID="delete-password-hint"
                isRequired
              >
                <input
                  id="delete-account-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className={styles.authInput}
                  required
                />
              </Field>
            ) : (
              <>
                <p className={styles.helperText}>
                  소셜 로그인 전용 계정은 현재 로그인 세션을 확인한 뒤 삭제합니다. 계속하려면 아래에 &quot;삭제&quot;를 입력해 주세요.
                </p>
                <Field
                  label={t('삭제 확인')}
                  inputID="delete-account-confirmation"
                  description={t('정확히 삭제라고 입력해야 계정을 영구 삭제할 수 있습니다.')}
                  descriptionID="delete-confirmation-hint"
                  isRequired
                >
                  <input
                    id="delete-account-confirmation"
                    type="text"
                    autoComplete="off"
                    value={deleteConfirmation}
                    onChange={(e) => setDeleteConfirmation(e.target.value)}
                    className={styles.authInput}
                    required
                  />
                </Field>
              </>
            )}

            <Action
              label={t('계정 영구 삭제')}
              tone="danger"
              type="submit"
              isLoading={isLoading}
              isDisabled={
                isLoading ||
                (hasPasswordAuth
                  ? !deletePassword.trim()
                  : deleteConfirmation.trim() !== "삭제")
              }
            />
          </form>
        </Surface>
      </div>
    </div>
  );
}

AccountManagementView.displayName = "AccountManagementView";
