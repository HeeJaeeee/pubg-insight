"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useState } from "react";
import type { FormEvent } from "react";

import { Action, Field, Status, Surface } from "@/ui/primitives";
import styles from "@/ui/auth/auth.module.css";

export type ResetPasswordMode = "request" | "requested" | "expired" | "confirm";

export interface ResetPasswordViewProps {
  mode: ResetPasswordMode;
  onRequestReset?: (email: string) => void | Promise<void>;
  onResetPassword?: (newPassword: string) => void | Promise<void>;
  onRetry?: () => void;
  errorMessage?: string;
  isLoading?: boolean;
  onNavigateToSignIn?: () => void;
}

export function ResetPasswordView({
  mode,
  onRequestReset,
  onResetPassword,
  onRetry,
  errorMessage,
  isLoading = false,
  onNavigateToSignIn,
}: ResetPasswordViewProps) {
    const t = useTranslations();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleRequestSubmit = (e: FormEvent) => {
    e.preventDefault();
    onRequestReset?.(email.trim());
  };

  const handleConfirmSubmit = (e: FormEvent) => {
    e.preventDefault();
    onResetPassword?.(password);
  };

  return (
    <div className={styles.authContainer}>
      <Surface title={t('비밀번호 재설정')} level={2}>
        {errorMessage ? (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <Status tone="danger">{errorMessage}</Status>
          </div>
        ) : null}

        {mode === "request" && (
          <form onSubmit={handleRequestSubmit} className={styles.authForm}>
            <p className={styles.helperText}>
              가입하신 이메일 주소를 입력하시면 비밀번호를 다시 설정할 수 있는 링크를 보내드립니다.
            </p>
            <Field
              label={t('이메일')}
              inputID="reset-email"
              isRequired
            >
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={styles.authInput}
                required
              />
            </Field>

            <Action
              label={t('재설정 링크 받기')}
              tone="primary"
              type="submit"
              isLoading={isLoading}
            />

            {onNavigateToSignIn ? (
              <div className={styles.footerLinks}>
                <button
                  type="button"
                  onClick={onNavigateToSignIn}
                  className={styles.authLink}
                >
                  {t('로그인으로 돌아가기')}</button>
              </div>
            ) : null}
          </form>
        )}

        {mode === "requested" && (
          <div className={styles.authForm}>
            <Status tone="info">
              이메일이 등록되어 있다면 재설정 링크가 전송되었습니다. 메일함을 확인해 주세요.
            </Status>
            <p className={styles.helperText}>
              계정 보호를 위해 등록되지 않은 이메일인 경우에도 동일한 메시지가 표시됩니다.
            </p>
            {onNavigateToSignIn ? (
              <Action
                label={t('로그인으로 돌아가기')}
                tone="default"
                onClick={onNavigateToSignIn}
              />
            ) : null}
          </div>
        )}

        {mode === "expired" && (
          <div className={styles.authForm} role="alert">
            <Status tone="danger">
              유효하지 않거나 만료된 링크입니다. 링크를 다시 요청해 주세요.
            </Status>
            <Action
              label={t('다시 요청')}
              tone="primary"
              onClick={onRetry}
            />
          </div>
        )}

        {mode === "confirm" && (
          <form onSubmit={handleConfirmSubmit} className={styles.authForm}>
            <p className={styles.helperText}>
              새로운 비밀번호를 입력해 주세요. (최소 15자 이상)
            </p>
            <Field
              label={t('새 비밀번호')}
              inputID="reset-new-password"
              isRequired
            >
              <input
                id="reset-new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={styles.authInput}
                minLength={15}
                maxLength={128}
                required
              />
            </Field>

            <Action
              label={t('비밀번호 재설정')}
              tone="primary"
              type="submit"
              isLoading={isLoading}
            />
          </form>
        )}
      </Surface>
    </div>
  );
}

ResetPasswordView.displayName = "ResetPasswordView";
