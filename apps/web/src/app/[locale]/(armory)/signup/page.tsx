"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { authClient } from "@/auth/client";
import { MEMBERSHIP_MIN_AGE, TERMS_VERSION } from "@/legal/versions";
import { V2_ROUTES } from "@/v2/data/paths";
import {
  AuthCheckbox,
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
import { socialCallbackURL } from "@/v2/scenes/auth/session";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { buildTurnstileFetchOptions, TurnstileWidget } from "@/app/[locale]/(armory)/turnstile-widget";
import { useLocale } from "next-intl";
import { localePath } from "@/i18n/navigation";

const MIN_PASSWORD = 15;

/**
 * Required items are processed for the membership contract (개인정보 보호법 제15조 제1항 제4호),
 * so the page gives a notice instead of a bundled "개인정보 수집 동의". Terms acceptance and the
 * 14+ confirmation are recorded (auth/consent.ts) and enforced on the server.
 */
function PrivacySummary() {
    const t = useTranslations();
  return (
    <details className={styles.summary}>
      <summary>{t('개인정보 처리 안내 (필수 항목)')}</summary>
      <dl>
        <dt>{t('항목')}</dt>
        <dd>{t('이메일, 이름(닉네임), 비밀번호(일방향 암호화)')}</dd>
        <dt>{t('목적')}</dt>
        <dd>{t('회원 식별·인증, 회원 기능 제공, 계정 보안')}</dd>
        <dt>{t('보유')}</dt>
        <dd>{t('회원 탈퇴 시 즉시 파기(백업은 최대 5주 후 순환 삭제)')}</dd>
        <dt>{t('국외 이전')}</dt>
        <dd>{t('인증 메일 발송(Resend, 미국), 보안 확인(Cloudflare, 미국)')}</dd>
      </dl>
      <Link href={V2_ROUTES.privacy} target="_blank" rel="noopener noreferrer">
        {t("개인정보 처리방침 전문 보기")}</Link>
    </details>
  );
}

function Signup() {
    const locale = useLocale();
    const t = useTranslations();
  const params = useSearchParams();
  const next = params.get("next");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [age, setAge] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const passwordError = attempted && password.length > 0 && password.length < MIN_PASSWORD ? t("비밀번호는 {v0}자 이상이어야 합니다.", { v0: MIN_PASSWORD }) : null;
  const consentMissing = attempted && (!terms || !age);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    setError(null);
    if (!terms || !age || password.length < MIN_PASSWORD || !name.trim() || !email.trim()) return;
    setBusy(true);
    try {
      const res = await authClient.signUp.email(
        {
          name: name.trim(),
          email: email.trim(),
          password,
          termsVersion: TERMS_VERSION,
          ageConfirmed: true,
          callbackURL: localePath(V2_ROUTES.verified, locale),
        },
        buildTurnstileFetchOptions(turnstileToken),
      );
      if (res.error) {
        const code = (res.error as { code?: string }).code;
        if (code === "TURNSTILE_REQUIRED" || code === "TURNSTILE_INVALID") setTurnstileRequired(true);
        setError(authErrorCopy(res.error, t("가입을 처리하지 못했습니다. 입력한 내용을 확인한 뒤 다시 시도하세요.")));
        return;
      }
      setSentTo(email.trim());
    } catch {
      setError(t("가입 중 문제가 생겼습니다. 잠시 후 다시 시도하세요."));
    } finally {
      if (turnstileToken) {
        setTurnstileToken(undefined);
        setTurnstileResetKey((k) => k + 1);
      }
      setBusy(false);
    }
  }

  async function resend() {
    if (!sentTo) return;
    setBusy(true);
    try {
      await authClient.sendVerificationEmail({ email: sentTo, callbackURL: localePath(V2_ROUTES.verified, locale) });
      setResent(true);
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: "google" | "discord" | "kakao") {
    setBusy(true);
    try {
      // consent is collected on the gate page right after the provider returns
      await authClient.signIn.social({ provider, callbackURL: socialCallbackURL(next, locale), errorCallbackURL: localePath(`${V2_ROUTES.login}?error=oauth`, locale) });
    } catch {
      setError(t("소셜 계정에 연결하지 못했습니다. 잠시 후 다시 시도하세요."));
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <AuthFrame
        eyebrow="Verify Email"
        title={t('메일함을 확인하세요')}
        lead={
          <p>
            {t("{v0}로 인증 링크를 보냈습니다. 링크를 누르면 가입이 완료됩니다.", { v0: sentTo })}</p>
        }
        footer={<TextLink href={V2_ROUTES.login}>{t('로그인으로 이동')}</TextLink>}
      >
        <AuthNotice>
          <p>{t('메일이 보이지 않으면 스팸함을 확인하세요. 이미 가입된 이메일이라면 새 메일이 발송되지 않을 수 있습니다.')}</p>
        </AuthNotice>
        {resent ? (
          <AuthNotice tone="success">{t('인증 메일을 다시 보냈습니다.')}</AuthNotice>
        ) : (
          <button type="button" className={styles.linkButton} onClick={resend} disabled={busy}>
            {t("인증 메일 다시 보내기")}</button>
        )}
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      eyebrow="Create Account"
      title={t('회원가입')}
      footer={
        <>
          <span>{t('이미 계정이 있나요?')}</span>
          <TextLink href={next ? `${V2_ROUTES.login}?next=${encodeURIComponent(next)}` : V2_ROUTES.login}>{t('로그인')}</TextLink>
        </>
      }
    >
      {error ? <AuthNotice tone="error">{t(error)}</AuthNotice> : null}
      <ProviderButtons providers={enabledProviders()} onSelect={social} disabled={busy} />
      <Divider>{t('또는 이메일로 가입')}</Divider>
      <form className={styles.form} onSubmit={submit} noValidate>
        <AuthField
          label={t('이름(닉네임)')}
          autoComplete="nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={64}
          required
          error={attempted && !name.trim() ? t("이름을 입력하세요.") : null}
        />
        <AuthField
          label={t('이메일')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          error={attempted && !email.trim() ? t("이메일을 입력하세요.") : null}
        />
        <AuthField
          label={t('비밀번호')}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={MIN_PASSWORD}
          maxLength={128}
          required
          hint={t("{v0}자 이상. 여러 단어를 이어 쓴 문장형 비밀번호를 권장합니다.", { v0: MIN_PASSWORD })}
          error={passwordError ?? (attempted && !password ? t("비밀번호를 입력하세요.") : null)}
        />
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid" }}>
          <legend className="v2-sr-only">{t('필수 동의')}</legend>
          <AuthCheckbox checked={terms} onChange={setTerms} invalid={consentMissing && !terms}>
            <b>{t('[필수]')}</b>{" "}
            {locale === "en" ? <>{t("에 동의합니다.")}{" "}</> : null}
            <Link href={V2_ROUTES.terms} target="_blank" rel="noopener noreferrer">
              {t('이용약관')}</Link>
            {locale !== "en" ? t("에 동의합니다.") : null}</AuthCheckbox>
          <AuthCheckbox checked={age} onChange={setAge} invalid={consentMissing && !age}>
            <b>{t('[필수]')}</b> {t("만 {v0}세 이상입니다.", { v0: MEMBERSHIP_MIN_AGE })}</AuthCheckbox>
        </fieldset>
        {consentMissing ? (
          <p className={styles.fieldError} role="alert">
            {t("필수 항목에 모두 동의해야 가입할 수 있습니다.")}</p>
        ) : null}
        <PrivacySummary />
        <TurnstileWidget required={turnstileRequired} resetKey={turnstileResetKey} onToken={setTurnstileToken} />
        <SubmitButton busy={busy}>{t('가입하고 인증 메일 받기')}</SubmitButton>
      </form>
    </AuthFrame>
  );
}

export default function V2SignupPage() {
  return (
    <>
      <SiteHeader homeHref="/" />
      <main id="main-content">
        <Suspense fallback={null}>
          <Signup />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
