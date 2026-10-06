"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useState } from "react";
import type { FormEvent } from "react";

import { TERMS_VERSION } from "@/legal/versions";
import { Action, Field, Status, Surface } from "@/ui/primitives";
import styles from "@/ui/auth/auth.module.css";

export interface SignUpViewProps {
  onSubmit?: (data: { name: string; email: string; password: string; termsVersion: string; ageConfirmed: true }) => void | Promise<void>;
  isVerificationPending?: boolean;
  submittedEmail?: string;
  errorMessage?: string;
  isLoading?: boolean;
  onNavigateToSignIn?: () => void;
}

export function SignUpView({
  onSubmit,
  isVerificationPending = false,
  submittedEmail,
  errorMessage,
  isLoading = false,
  onNavigateToSignIn,
}: SignUpViewProps) {
    const t = useTranslations();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!termsAccepted || !ageConfirmed) return;
    onSubmit?.({
      name: name.trim(),
      email: email.trim(),
      password,
      termsVersion: TERMS_VERSION,
      ageConfirmed: true,
    });
  };

  return (
    <div className={styles.authContainer}>
      <Surface title={t('회원가입')} level={2}>
        {errorMessage ? (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <Status tone="danger">{errorMessage}</Status>
          </div>
        ) : null}

        {isVerificationPending ? (
          <div className={styles.authForm}>
            <Status tone="info">
              인증 메일이 발송되었습니다. 입력하신 <strong>{submittedEmail}</strong> 주소로 전송된 인증 링크를 확인하여 가입을 완료하세요.
            </Status>
            <p className={styles.helperText}>
              메일이 도착하지 않았을 경우 스팸 편지함을 확인하거나 잠시 후 다시 시도해 주세요.
            </p>
            {onNavigateToSignIn ? (
              <Action
                label={t('로그인으로 이동')}
                tone="default"
                onClick={onNavigateToSignIn}
              />
            ) : null}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.authForm}>
            <Field
              label={t('이름')}
              inputID="signup-name"
              isRequired
            >
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={styles.authInput}
                required
              />
            </Field>

            <Field
              label={t('이메일')}
              inputID="signup-email"
              isRequired
            >
              <input
                id="signup-email"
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
              inputID="signup-password"
              description={t('최소 15자 이상의 안전한 암호 또는 패스프레이즈')}
              descriptionID="signup-password-hint"
              isRequired
            >
              <input
                id="signup-password"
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

            <label className={styles.helperText} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <input type="checkbox" checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} required />
              <span>
                {t('[필수]')}<a href="/v2/terms" target="_blank" rel="noopener noreferrer">{t('이용약관')}</a>에 동의합니다. 개인정보 처리 내용은{" "}
                <a href="/v2/privacy" target="_blank" rel="noopener noreferrer">{t('개인정보 처리방침')}</a>에서 확인할 수 있습니다.
              </span>
            </label>
            <label className={styles.helperText} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <input type="checkbox" checked={ageConfirmed} onChange={(e) => setAgeConfirmed(e.target.checked)} required />
              <span>{t('[필수] 만 14세 이상입니다.')}</span>
            </label>

            <Action
              label={t('회원가입')}
              tone="primary"
              type="submit"
              isLoading={isLoading}
            />

            {onNavigateToSignIn ? (
              <div className={styles.footerLinks}>
                <span className={styles.helperText}>{t('이미 계정이 있으신가요?')}</span>
                <button
                  type="button"
                  onClick={onNavigateToSignIn}
                  className={styles.authLink}
                >
                  {t('로그인')}</button>
              </div>
            ) : null}
          </form>
        )}
      </Surface>
    </div>
  );
}

SignUpView.displayName = "SignUpView";
