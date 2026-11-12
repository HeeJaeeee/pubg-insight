"use client";
import type { ReactNode } from "react";

import { useAuthSession } from "@/api/authQuery";
import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { V2_ROUTES } from "@/v2/data/paths";
import admin from "@/v2/scenes/admin/admin.module.css";
import styles from "@/v2/scenes/notices/notices.module.css";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";

const MENU = [
  { href: V2_ROUTES.admin, label: "개요" },
  { href: V2_ROUTES.adminUsers, label: "회원" },
  { href: V2_ROUTES.adminNotices, label: "공지사항" },
  { href: V2_ROUTES.adminPatchNotes, label: "패치노트" },
  { href: V2_ROUTES.adminMaintenance, label: "점검" },
] as const;

/**
 * Frame for every /admin page: header, one menu and the single sign-in / administrator + 2FA gate.
 * The gate only decides what to show; every action is authorised again by the API and Better Auth.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const session = useAuthSession();
  const me = session.data?.user as { role?: string; twoFactorEnabled?: boolean } | undefined;
  const isAdmin = me?.role === "admin" && me.twoFactorEnabled === true;
  const current = pathname.replace(/\/$/, "") || "/";

  let body: ReactNode;
  if (session.isPending) body = <p className={styles.note}>{t("확인하는 중…")}</p>;
  else if (!session.data?.session) {
    body = (
      <p className={styles.note}>
        {t("관리자 계정으로")} <Link href={`${V2_ROUTES.login}?next=${encodeURIComponent(current)}`}>{t("로그인")}</Link>
        {t("하세요.")}
      </p>
    );
  } else if (!isAdmin) {
    body = (
      <p className={styles.note} role="alert">
        {t("관리자만 사용할 수 있습니다. 2단계 인증을 켠 관리자 계정이 필요합니다.")}
      </p>
    );
  } else body = children;

  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        {isAdmin ? (
          <nav className={admin.menu} aria-label={t("관리자 메뉴")}>
            {MENU.map((item) => (
              <Link key={item.href} href={item.href} aria-current={current === item.href ? "page" : undefined}>
                {t(item.label)}
              </Link>
            ))}
          </nav>
        ) : null}
        {isAdmin ? body : <section className={styles.page}>{body}</section>}
      </main>
      <SiteFooter />
    </>
  );
}
