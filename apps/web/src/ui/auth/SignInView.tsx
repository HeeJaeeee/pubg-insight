"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useState } from "react";
import type { FormEvent } from "react";

import { Action, Field, Status, Surface } from "@/ui/primitives";
import styles from "@/ui/auth/auth.module.css";
import { OAUTH_LABEL, ProviderLogo } from "@/ui/auth/ProviderLogo";

export interface SignInViewProps {
  onSubmit?: (credentials: { email: string; password: string }) => void | Promise<void>;
  onOAuth?: (provider: "google" | "discord" | "kakao") => void | Promise<void>;
  onVerifyTotp?: (code: string) => void | Promise<void>;
  onVerifyBackupCode?: (code: string) => void | Promise<void>;
  errorMessage?: string;
  isTwoFactorRequired?: boolean;
  isLoading?: boolean;
  kakaoEnabled?: boolean;
  onNavigateToSignUp?: () => void;
  onNavigateToReset?: () => void;
}

export function SignInView({
  onSubmit,
  onOAuth,
  onVerifyTotp,
  onVerifyBackupCode,
  errorMessage,
  isTwoFactorRequired = false,
  isLoading = false,
  kakaoEnabled = false,
  onNavigateToSignUp,
  onNavigateToReset,
}: SignInViewProps) {
    const t = useTranslations();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [twoFactorMethod, setTwoFactorMethod] = useState<"totp" | "backup">("totp");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isTwoFactorRequired) {
      const code = totpCode.trim();
      if (twoFactorMethod === "backup") {
        onVerifyBackupCode?.(code);
      } else {
        onVerifyTotp?.(code);
      }
    } else {
      onSubmit?.({ email: email.trim(), password });
    }
  };

  return (
    <div className={styles.authContainer}>
      <Surface title={isTwoFactorRequired ? t('2단계 인증') : t('로그인')} level={2}>
        {errorMessage ? (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <Status tone="danger">{errorMessage}</Status>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className={styles.authForm} noValidate={false}>
          {isTwoFactorRequired ? (
            <>
              <p className={styles.helperText}>
                {twoFactorMethod === "backup"
                  ? "저장해 둔 5자-5자 형식의 복구 코드 하나를 입력하세요. 사용한 코드는 다시 사용할 수 없습니다."
                  : "등록된 인증 앱(Google Authenticator 등)의 6자리 2단계 인증 코드를 입력하세요."}
              </p>
              <Field
                label={twoFactorMethod === "backup" ? "복구 코드" : t('인증 코드')}
                inputID={twoFactorMethod === "backup" ? "signin-backup-code" : "signin-totp"}
                description={
                  twoFactorMethod === "backup"
                    ? "저장해 둔 5자-5자 형식의 일회용 복구 코드"
                    : t('인증 앱에 표시된 6자리 숫자')
                }
                descriptionID="two-factor-code-help"
                isRequired
              >
                <input
                  id={twoFactorMethod === "backup" ? "signin-backup-code" : "signin-totp"}
                  type="text"
                  inputMode={twoFactorMethod === "backup" ? "text" : "numeric"}
                  maxLength={twoFactorMethod === "backup" ? 11 : 6}
                  autoComplete="one-time-code"
                  value={totpCode}
                  onChange={(event) =>
                    setTotpCode(
                      twoFactorMethod === "backup"
                        ? event.target.value.slice(0, 11)
                        : event.target.value.replace(/\D/g, "").slice(0, 6),
                    )
                  }
                  className={styles.authInput}
                  aria-describedby="two-factor-code-help"
                  required
                />
              </Field>
              <Action
                label={t('인증 확인')}
                tone="primary"
                type="submit"
                isLoading={isLoading}
              />
              <button
                type="button"
                className={styles.authLink}
                onClick={() => {
                  setTotpCode("");
                  setTwoFactorMethod((method) =>
                    method === "backup" ? "totp" : "backup",
                  );
                }}
                disabled={isLoading}
              >
                {twoFactorMethod === "backup" ? "인증 앱 코드 사용" : "복구 코드 사용"}
              </button>
            </>
          ) : (
            <>
              <Field
                label={t('이메일')}
                inputID="signin-email"
                isRequired
              >
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={styles.authInput}
                  required
                />
              </Field>

              <Field
                label={t('비밀번호')}
                inputID="signin-password"
                isRequired
              >
                <input
                  id="signin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={styles.authInput}
                  required
                />
              </Field>

              <Action
                label={t('로그인')}
                tone="primary"
                type="submit"
                isLoading={isLoading}
              />

              <div className={styles.divider}>{t('또는')}</div>

              <div className={styles.oauthGroup}>
                {(["google", "discord", ...(kakaoEnabled ? (["kakao"] as const) : [])] as const).map((provider) => (
                  <Action
                    key={provider}
                    label={OAUTH_LABEL[provider]}
                    icon={<ProviderLogo provider={provider} />}
                    tone="default"
                    onClick={() => onOAuth?.(provider)}
                    isDisabled={isLoading}
                  />
                ))}
              </div>

              <div className={styles.footerLinks}>
                {onNavigateToReset ? (
                  <button
                    type="button"
                    onClick={onNavigateToReset}
                    className={styles.authLink}
                  >
                    비밀번호 찾기
                  </button>
                ) : null}
                {onNavigateToSignUp ? (
                  <button
                    type="button"
                    onClick={onNavigateToSignUp}
                    className={styles.authLink}
                  >
                    {t('회원가입')}</button>
                ) : null}
              </div>
            </>
          )}
        </form>
      </Surface>
    </div>
  );
}

SignInView.displayName = "SignInView";
