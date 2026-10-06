"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { useAuthSession } from "@/api/authQuery";
import { authClient } from "@/auth/client";
import { MEMBERSHIP_MIN_AGE, TERMS_EFFECTIVE_DATE, TERMS_VERSION } from "@/legal/versions";
import { safeNextPath, V2_ROUTES } from "@/v2/data/paths";
import { AuthCheckbox, authErrorCopy, AuthFrame, AuthNotice, SubmitButton } from "@/v2/scenes/auth/AuthKit";
import styles from "@/v2/scenes/auth/auth.module.css";
import { hasCurrentConsent } from "@/v2/scenes/auth/session";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { useRouter } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import { localePath } from "@/i18n/navigation";

/**
 * Consent gate: social sign-ups (no form of ours before the provider) and members whose
 * accepted terms version is outdated land here before using member features.
 */
function Welcome() {
    const locale = useLocale();
    const t = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const next = safeNextPath(useSearchParams().get("next"));
  const session = useAuthSession();
  const user = session.data?.user as (Record<string, unknown> & { name?: string; termsVersion?: unknown }) | undefined;
  const [terms, setTerms] = useState(false);
  const [age, setAge] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const signedOut = session.isFetched && !session.data?.session;
  const consented = hasCurrentConsent(user);
  useEffect(() => {
    if (signedOut) router.replace(`${V2_ROUTES.login}?next=${encodeURIComponent(next)}`);
    else if (consented) router.replace(next);
  }, [signedOut, consented, next, router]);

  async function accept(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    if (!terms || !age) return;
    setBusy(true);
    setError(null);
    try {
      const res = await authClient.updateUser({ termsVersion: TERMS_VERSION, ageConfirmed: true });
      if (res.error) {
        setError(authErrorCopy(res.error, t("동의 내용을 저장하지 못했습니다. 다시 시도하세요.")));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
      router.replace(next);
    } catch {
      setError(t("동의 내용을 저장하지 못했습니다. 다시 시도하세요."));
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    await authClient.signOut().catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
    router.replace("/v2");
  }

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    try {
      const res = await authClient.deleteUser({ callbackURL: localePath("/v2", locale) });
      if (res.error) {
        setError(t("계정을 삭제하지 못했습니다. 다시 로그인한 직후에 시도하세요."));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
      router.replace("/v2");
    } finally {
      setBusy(false);
    }
  }

  if (!session.isFetched || signedOut || consented) {
    return (
      <AuthFrame eyebrow="Welcome" title={t('확인 중…')}>
        <p className={styles.hint} aria-busy="true">
          {t("계정 상태를 확인하고 있습니다.")}</p>
      </AuthFrame>
    );
  }

  const outdated = typeof user?.termsVersion === "string";
  return (
    <AuthFrame
      eyebrow={outdated ? "Terms Updated" : "Welcome"}
      title={outdated ? t("약관이 바뀌었습니다") : user?.name ? t("{v0}님, 환영합니다", { v0: user.name }) : t("환영합니다")}
      lead={
        <p>
          {outdated
            ? t("{v0}부터 시행되는 이용약관을 확인하고 동의하면 회원 기능을 계속 쓸 수 있습니다.", { v0: t(TERMS_EFFECTIVE_DATE) })
            : t("회원 기능을 쓰려면 아래 필수 항목에 동의해 주세요.")}
        </p>
      }
    >
      {error ? <AuthNotice tone="error">{t(error)}</AuthNotice> : null}
      <form className={styles.form} onSubmit={accept} noValidate>
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid" }}>
          <legend className="v2-sr-only">{t('필수 동의')}</legend>
          <AuthCheckbox checked={terms} onChange={setTerms} invalid={attempted && !terms}>
            <b>{t('[필수]')}</b>{" "}
            {locale === "en" ? <>{t("에 동의합니다.")}{" "}</> : null}
            <Link href={V2_ROUTES.terms} target="_blank" rel="noopener noreferrer">
              {t('이용약관')}</Link>
            {locale !== "en" ? t("에 동의합니다.") : null}</AuthCheckbox>
          <AuthCheckbox checked={age} onChange={setAge} invalid={attempted && !age}>
            <b>{t('[필수]')}</b> {t("만 {v0}세 이상입니다.", { v0: MEMBERSHIP_MIN_AGE })}</AuthCheckbox>
        </fieldset>
        {attempted && (!terms || !age) ? (
          <p className={styles.fieldError} role="alert">
            {t("필수 항목에 모두 동의해야 회원 기능을 쓸 수 있습니다.")}</p>
        ) : null}
        <p className={styles.hint}>
          {t("소셜 계정에서 받은 이메일·이름·프로필 사진은")}{" "}
          <Link href={V2_ROUTES.privacy} target="_blank" rel="noopener noreferrer" className={styles.inlineLink}>
            {t('개인정보 처리방침')}</Link>
          {t("에 따라 처리합니다.")}</p>
        <SubmitButton busy={busy}>{t('동의하고 계속하기')}</SubmitButton>
      </form>
      <div className={styles.row}>
        <button type="button" className={styles.linkButton} onClick={leave} disabled={busy}>
          {t("동의하지 않고 로그아웃")}</button>
        {confirmDelete ? (
          <button type="button" className={styles.linkButton} onClick={deleteAccount} disabled={busy}>
            {t("정말 계정 삭제")}</button>
        ) : (
          <button type="button" className={styles.linkButton} onClick={() => setConfirmDelete(true)} disabled={busy}>
            {outdated ? t("동의하지 않고 회원 탈퇴") : t("가입하지 않고 계정 삭제")}
          </button>
        )}
      </div>
      <p className={styles.hint}>{t("만 {v0}세 미만이면 가입할 수 없으니 계정 삭제를 선택해 주세요.", { v0: MEMBERSHIP_MIN_AGE })}</p>
    </AuthFrame>
  );
}

export default function V2WelcomePage() {
  return (
    <>
      <SiteHeader homeHref="/v2" />
      <main id="main-content">
        <Suspense fallback={null}>
          <Welcome />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
