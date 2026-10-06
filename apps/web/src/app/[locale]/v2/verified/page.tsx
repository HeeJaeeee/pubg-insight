"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { V2_ROUTES } from "@/v2/data/paths";
import { AuthFrame, AuthNotice, TextLink } from "@/v2/scenes/auth/AuthKit";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

/** Landing for the email-verification link (Better Auth adds ?error=… when it fails). */
function Verified() {
    const t = useTranslations();
  const error = useSearchParams().get("error");
  if (error) {
    return (
      <AuthFrame eyebrow="Verify Email" title={t('인증하지 못했습니다')} footer={<TextLink href={V2_ROUTES.login}>{t('로그인으로 이동')}</TextLink>}>
        <AuthNotice tone="error">
          <p>{t('인증 링크가 만료되었거나 이미 사용되었습니다. 로그인 화면에서 인증 메일을 다시 받을 수 있습니다.')}</p>
        </AuthNotice>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame eyebrow="Verify Email" title={t('이메일 인증 완료')}>
      <AuthNotice tone="success">
        <p>{t('가입이 완료되었습니다. 이제 로그인해서 즐겨찾기와 비교 저장을 쓸 수 있습니다.')}</p>
      </AuthNotice>
      <TextLink href={V2_ROUTES.login}>{t('로그인하기')}</TextLink>
    </AuthFrame>
  );
}

export default function V2VerifiedPage() {
  return (
    <>
      <SiteHeader homeHref="/v2" />
      <main id="main-content">
        <Suspense fallback={null}>
          <Verified />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
