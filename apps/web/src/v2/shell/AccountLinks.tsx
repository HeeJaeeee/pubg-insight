"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useEffect } from "react";

import { useAuthSession } from "@/api/authQuery";
import { V2_ROUTES } from "@/v2/data/paths";
import { hasCurrentConsent } from "@/v2/scenes/auth/session";
import { usePathname, useRouter } from "@/i18n/navigation";

/** Pages a signed-in member without current consent may still open. */
const CONSENT_EXEMPT = new Set<string>([V2_ROUTES.welcome, V2_ROUTES.privacy, V2_ROUTES.terms]);

export function AccountLinks() {
    const t = useTranslations();
  const session = useAuthSession();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const signedIn = Boolean(session.data?.session);
  const needsConsent = signedIn && !hasCurrentConsent(session.data?.user as Record<string, unknown> | undefined);

  // consent gate: members see the terms (again) before using member features
  useEffect(() => {
    if (needsConsent && pathname.startsWith("/v2") && !CONSENT_EXEMPT.has(pathname)) {
      router.replace(`${V2_ROUTES.welcome}?next=${encodeURIComponent(pathname)}`);
    }
  }, [needsConsent, pathname, router]);

  if (signedIn) {
    return (
      <Link href={V2_ROUTES.account} aria-current={pathname === V2_ROUTES.account ? "page" : undefined}>
        {t('내 계정')}</Link>
    );
  }
  // return to the current page after signing in (auth pages themselves are excluded)
  const next = pathname.startsWith("/v2") && !/\/(login|signup|reset-password|verified|welcome)$/.test(pathname) ? pathname : null;
  return (
    <>
      <Link href={next ? `${V2_ROUTES.login}?next=${encodeURIComponent(next)}` : V2_ROUTES.login}>{t('로그인')}</Link>
      <Link href={V2_ROUTES.signup}>{t('회원가입')}</Link>
    </>
  );
}
