"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { authClient } from "@/auth/client";
import { V2_ROUTES } from "@/v2/data/paths";
import {
  authErrorCopy,
  AuthField,
  AuthFrame,
  AuthNotice,
  Divider,
  enabledProviders,
  ProviderButtons,
  SubmitButton,
  TextLink,
} from "@/v2/scenes/auth/AuthKit";
import styles from "@/v2/scenes/auth/auth.module.css";
import { BANNED_CODE, BannedNotice } from "@/v2/scenes/auth/BannedNotice";
import { socialCallbackURL, useAfterSignIn } from "@/v2/scenes/auth/session";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { buildTurnstileFetchOptions, TurnstileWidget } from "@/app/[locale]/(armory)/turnstile-widget";
import { useLocale } from "next-intl";
import { localePath } from "@/i18n/navigation";

type Step = "password" | "totp" | "backup";

function Login() {
    const locale = useLocale();
    const t = useTranslations();
  const params = useSearchParams();
  const next = params.get("next");
  const afterSignIn = useAfterSignIn();
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [busy, setBusy] = useState(false);
  // A suspended account comes back from the social sign-in as ?error=oauth&error=BANNED_USER&error_description=<signed notice>
  const bannedByRedirect = params.getAll("error").includes(BANNED_CODE);
  const [banToken, setBanToken] = useState<string | null>(bannedByRedirect ? params.get("error_description") : null);
  const [banned, setBanned] = useState(bannedByRedirect);
  const [error, setError] = useState<string | null>(
    params.get("error") && !bannedByRedirect ? t("소셜 로그인이 취소되었거나 실패했습니다. 다시 시도하세요.") : null,
  );
  const showBanned = (token: string | undefined) => {
    setError(null);
    setBanToken(token ?? null);
    setBanned(true);
  };
  const [unverified, setUnverified] = useState(false);
  const [resent, setResent] = useState(false);
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const consumeTurnstile = () => {
    if (turnstileToken) {
      setTurnstileToken(undefined);
      setTurnstileResetKey((k) => k + 1);
    }
  };

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setBanned(false);
    setUnverified(false);
    try {
      const res = await authClient.signIn.email({ email: email.trim(), password }, buildTurnstileFetchOptions(turnstileToken));
      if (res.error) {
        const code = (res.error as { code?: string }).code;
        if (code === BANNED_CODE) {
          showBanned(res.error.message);
          return;
        }
        if (code === "TURNSTILE_REQUIRED" || code === "TURNSTILE_INVALID") setTurnstileRequired(true);
        if (code === "EMAIL_NOT_VERIFIED") setUnverified(true);
        setError(authErrorCopy(res.error, t("이메일 또는 비밀번호가 올바르지 않습니다.")));
        return;
      }
      if ((res.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        setStep("totp");
        return;
      }
      await afterSignIn(next);
    } catch {
      setError(t("로그인 중 문제가 생겼습니다. 잠시 후 다시 시도하세요."));
    } finally {
      consumeTurnstile();
      setBusy(false);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        step === "totp"
          ? await authClient.twoFactor.verifyTotp({ code: code.trim(), trustDevice })
          : await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice });
      if (res.error) {
        if ((res.error as { code?: string }).code === BANNED_CODE) {
          setStep("password");
          showBanned(res.error.message);
          return;
        }
        setError(step === "totp" ? t("인증 코드가 올바르지 않거나 만료되었습니다.") : t("복구 코드가 올바르지 않거나 이미 사용되었습니다."));
        return;
      }
      await afterSignIn(next);
    } catch {
      setError(t("인증 코드를 확인하지 못했습니다. 잠시 후 다시 시도하세요."));
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setBusy(true);
    try {
      await authClient.sendVerificationEmail({ email: email.trim(), callbackURL: localePath(V2_ROUTES.verified, locale) });
      setResent(true);
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: "google" | "discord" | "kakao") {
    setBusy(true);
    setError(null);
    setBanned(false);
    try {
      await authClient.signIn.social({
        provider,
        callbackURL: socialCallbackURL(next, locale),
        errorCallbackURL: localePath(`${V2_ROUTES.login}?error=oauth`, locale),
      });
    } catch {
      setError(t("소셜 로그인에 연결하지 못했습니다. 잠시 후 다시 시도하세요."));
      setBusy(false);
    }
  }

  if (step !== "password") {
    return (
      <AuthFrame
        eyebrow="Two-Factor"
        title={t('2단계 인증')}
        lead={<p>{step === "totp" ? t("인증 앱에 표시된 6자리 코드를 입력하세요.") : t("저장해 둔 복구 코드 중 하나를 입력하세요. 한 번 쓴 코드는 다시 쓸 수 없습니다.")}</p>}
      >
        {error ? <AuthNotice tone="error">{t(error)}</AuthNotice> : null}
        <form className={styles.form} onSubmit={submitCode} noValidate>
          <AuthField
            label={step === "totp" ? t('인증 코드') : t("복구 코드")}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode={step === "totp" ? "numeric" : "text"}
            autoComplete="one-time-code"
            maxLength={step === "totp" ? 6 : 32}
            required
            autoFocus
          />
          <label className={styles.checkText} style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}>
            <input type="checkbox" checked={trustDevice} onChange={(e) => setTrustDevice(e.target.checked)} />{t("이 기기를 30일 동안 신뢰하기")}</label>
          <SubmitButton busy={busy}>{t('확인')}</SubmitButton>
        </form>
        <div className={styles.row}>
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => {
              setCode("");
              setError(null);
              setStep(step === "totp" ? "backup" : "totp");
            }}
          >
            {step === "totp" ? t("복구 코드로 로그인") : t("인증 앱 코드로 로그인")}
          </button>
          <button type="button" className={styles.linkButton} onClick={() => setStep("password")}>
            {t("처음으로")}</button>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      eyebrow="Sign In"
      title={t('로그인')}
      footer={
        <>
          <span>{t('계정이 없나요?')}</span>
          <TextLink href={next ? `${V2_ROUTES.signup}?next=${encodeURIComponent(next)}` : V2_ROUTES.signup}>{t('회원가입')}</TextLink>
        </>
      }
    >
      {banned ? <BannedNotice token={banToken} /> : null}
      {error ? (
        <AuthNotice tone="error">
          <p>{t(error)}</p>
          {unverified ? (
            resent ? (
              <p>{t('인증 메일을 다시 보냈습니다. 메일함을 확인하세요.')}</p>
            ) : (
              <button type="button" className={styles.linkButton} onClick={resendVerification} disabled={busy}>
                {t("인증 메일 다시 보내기")}</button>
            )
          ) : null}
        </AuthNotice>
      ) : null}
      <ProviderButtons providers={enabledProviders()} onSelect={social} disabled={busy} />
      <Divider>{t('또는 이메일로 로그인')}</Divider>
      <form className={styles.form} onSubmit={submitPassword}>
        <AuthField label={t('이메일')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <AuthField
          label={t('비밀번호')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          maxLength={128}
        />
        <div className={styles.turnstile}>
          <TurnstileWidget required={turnstileRequired} resetKey={turnstileResetKey} onToken={setTurnstileToken} />
        </div>
        <SubmitButton busy={busy}>{t('로그인')}</SubmitButton>
      </form>
      <div className={styles.row}>
        <TextLink href={V2_ROUTES.resetPassword}>{t('비밀번호를 잊으셨나요?')}</TextLink>
      </div>
    </AuthFrame>
  );
}

export default function V2LoginPage() {
  return (
    <>
      <SiteHeader homeHref="/" />
      <main id="main-content">
        <Suspense fallback={null}>
          <Login />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
