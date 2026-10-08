"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { authClient } from "@/auth/client";
import { V2_ROUTES } from "@/v2/data/paths";
import { authErrorCopy, AuthField, AuthFrame, AuthNotice, SubmitButton, TextLink } from "@/v2/scenes/auth/AuthKit";
import styles from "@/v2/scenes/auth/auth.module.css";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { buildTurnstileFetchOptions, TurnstileWidget } from "@/app/[locale]/(armory)/turnstile-widget";
import { useLocale } from "next-intl";
import { localePath } from "@/i18n/navigation";

const MIN_PASSWORD = 15;
type Mode = "request" | "requested" | "confirm" | "expired" | "done";

function Reset() {
    const locale = useLocale();
    const t = useTranslations();
  const params = useSearchParams();
  const token = params.get("token");
  // Better Auth redirects an invalid/expired link here with ?error=INVALID_TOKEN
  const [mode, setMode] = useState<Mode>(params.get("error") ? "expired" : token ? "confirm" : "request");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  async function request(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: localePath(V2_ROUTES.resetPassword, locale) }, buildTurnstileFetchOptions(turnstileToken));
      const code = (res.error as { code?: string } | null)?.code;
      if (code === "TURNSTILE_REQUIRED" || code === "TURNSTILE_INVALID" || code === "AUTH_BACKOFF") {
        if (code !== "AUTH_BACKOFF") setTurnstileRequired(true);
        setError(authErrorCopy(res.error, ""));
        return;
      }
      // same notice whether or not the address has an account (no account enumeration)
      setMode("requested");
    } catch {
      setError(t("요청을 보내지 못했습니다. 잠시 후 다시 시도하세요."));
    } finally {
      if (turnstileToken) {
        setTurnstileToken(undefined);
        setTurnstileResetKey((k) => k + 1);
      }
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    setError(null);
    if (password.length < MIN_PASSWORD || password !== confirm) return;
    if (!token) {
      setMode("expired");
      return;
    }
    setBusy(true);
    try {
      const res = await authClient.resetPassword({ newPassword: password, token });
      if (res.error) {
        const code = (res.error as { code?: string }).code;
        if (code === "PASSWORD_COMPROMISED" || code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") {
          setError(authErrorCopy(res.error, ""));
          return;
        }
        setMode("expired");
        return;
      }
      setMode("done");
    } catch {
      setMode("expired");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "requested") {
    return (
      <AuthFrame eyebrow="Reset Password" title={t('메일을 보냈습니다')} footer={<TextLink href={V2_ROUTES.login}>{t('로그인으로 돌아가기')}</TextLink>}>
        <AuthNotice>
          <p>{t('가입된 이메일이라면 비밀번호 재설정 링크가 도착합니다. 링크는 1시간 동안 유효합니다.')}</p>
        </AuthNotice>
        <button type="button" className={styles.linkButton} onClick={() => setMode("request")}>
          {t("다른 이메일로 다시 요청")}</button>
      </AuthFrame>
    );
  }
  if (mode === "expired") {
    return (
      <AuthFrame eyebrow="Reset Password" title={t('링크를 쓸 수 없습니다')} footer={<TextLink href={V2_ROUTES.login}>{t('로그인으로 돌아가기')}</TextLink>}>
        <AuthNotice tone="error">
          <p>{t('재설정 링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청하세요.')}</p>
        </AuthNotice>
        <button type="button" className={styles.linkButton} onClick={() => setMode("request")}>
          {t("재설정 링크 다시 받기")}</button>
      </AuthFrame>
    );
  }
  if (mode === "done") {
    return (
      <AuthFrame eyebrow="Reset Password" title={t('비밀번호를 바꿨습니다')}>
        <AuthNotice tone="success">
          <p>{t('보안을 위해 모든 기기에서 로그아웃되었습니다. 새 비밀번호로 다시 로그인하세요.')}</p>
        </AuthNotice>
        <TextLink href={V2_ROUTES.login}>{t('로그인하기')}</TextLink>
      </AuthFrame>
    );
  }
  if (mode === "confirm") {
    return (
      <AuthFrame eyebrow="Reset Password" title={t('새 비밀번호 설정')}>
        {error ? <AuthNotice tone="error">{t(error)}</AuthNotice> : null}
        <form className={styles.form} onSubmit={reset} noValidate>
          <AuthField
            label={t('새 비밀번호')}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={MIN_PASSWORD}
            maxLength={128}
            required
            hint={t("{v0}자 이상", { v0: MIN_PASSWORD })}
            error={attempted && password.length < MIN_PASSWORD ? t("비밀번호는 {v0}자 이상이어야 합니다.", { v0: MIN_PASSWORD }) : null}
          />
          <AuthField
            label={t('새 비밀번호 확인')}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            maxLength={128}
            required
            error={attempted && confirm !== password ? t("비밀번호가 서로 다릅니다.") : null}
          />
          <SubmitButton busy={busy}>{t('비밀번호 바꾸기')}</SubmitButton>
        </form>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      eyebrow="Reset Password"
      title={t('비밀번호 재설정')}
      lead={<p>{t('가입한 이메일을 입력하면 재설정 링크를 보내 드립니다. 소셜 로그인만 쓰는 계정은 해당 서비스로 로그인하세요.')}</p>}
      footer={<TextLink href={V2_ROUTES.login}>{t('로그인으로 돌아가기')}</TextLink>}
    >
      {error ? <AuthNotice tone="error">{t(error)}</AuthNotice> : null}
      <form className={styles.form} onSubmit={request}>
        <AuthField label={t('이메일')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TurnstileWidget required={turnstileRequired} resetKey={turnstileResetKey} onToken={setTurnstileToken} />
        <SubmitButton busy={busy}>{t('재설정 링크 받기')}</SubmitButton>
      </form>
    </AuthFrame>
  );
}

export default function V2ResetPasswordPage() {
  return (
    <>
      <SiteHeader homeHref="/" />
      <main id="main-content">
        <Suspense fallback={null}>
          <Reset />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
