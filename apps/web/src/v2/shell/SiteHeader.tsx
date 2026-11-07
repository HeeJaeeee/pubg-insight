"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link, usePathname, localePath } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import type { MouseEvent, ReactNode } from "react";

import { V2_ROUTES } from "@/v2/data/paths";
import { ThemeToggle } from "@/v2/shell/ThemeToggle";
import { Wordmark } from "@/v2/foundation/primitives";
import styles from "@/v2/shell/shell.module.css";

export interface SiteNav {
  leaderboard: string;
  compare: string;
  patchNotes?: string;
  weapons?: string;
  notices?: string;
}

/** Real product routes. */
export const V2_NAV: SiteNav = { leaderboard: "/leaderboards", compare: "/compare", weapons: "/weapons", patchNotes: "/patch-notes", notices: "/notices" };
/** Lab mirrors (fixtures only). */
export const LAB_NAV: SiteNav = { leaderboard: "/lab/leaderboard", compare: "/lab/compare" };

export interface SiteHeaderProps {
  homeHref?: string;
  /** Header-middle player search (every page after the home screen). */
  center?: ReactNode;
  /** Right-side utilities: account links, view toggle. */
  utility?: ReactNode;
  /** Primary site menu (leaderboard, compare); `false` only for internal lab tooling pages. */
  nav?: SiteNav | false;
}

/** Persistent header. Named for view transitions so it stays anchored during route changes. */
export function SiteHeader({ homeHref = "/", center, utility, nav = V2_NAV }: SiteHeaderProps) {
    const t = useTranslations();
  const pathname = usePathname() ?? "";
  const current = (href: string) => (pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined);
  return (
    <header className={styles.header} data-search={center ? "" : undefined} style={{ viewTransitionName: "v2-header" }}>
      <Link href={homeHref} className={styles.brand} aria-label={t('PUBG Insight 홈')}>
        <Wordmark />
      </Link>
      {nav ? (
        <nav className={styles.nav} aria-label={t('주요 메뉴')}>
          <Link href={nav.leaderboard} aria-current={current(nav.leaderboard)}>
            {t("랭킹")}</Link>
          <Link href={nav.compare} aria-current={current(nav.compare)}>
            <span className={styles.navLong}>{t('플레이어')}{' '}</span>{t("비교")}</Link>
          {nav.weapons ? (
            <Link href={nav.weapons} aria-current={current(nav.weapons)}>
              {t("무기 랭킹")}
            </Link>
          ) : null}
          {nav.patchNotes ? (
            <Link href={nav.patchNotes} aria-current={current(nav.patchNotes)}>
              {t("패치노트")}
            </Link>
          ) : null}
          {nav.notices ? (
            <Link href={nav.notices} aria-current={current(nav.notices)}>
              {t("공지사항")}
            </Link>
          ) : null}
        </nav>
      ) : null}
      {center ? <div className={styles.center}>{center}</div> : null}
      <div className={styles.utility}>
        <ThemeToggle />
        {utility}
      </div>
    </header>
  );
}

function GlobeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path d="M2 12h20" />
    </svg>
  );
}

export function SiteFooter() {
    const t = useTranslations();
  const locale = useLocale();
  return (
    <footer className={styles.footer}>
      <div className={styles.footerTop}>
        <nav className={styles.footerNav} aria-label={t('약관 및 정책')}>
          {/* 개인정보 처리방침 is emphasised so it is easy to find */}
          <Link href={V2_ROUTES.privacy} className={styles.privacyLink}>
            {t('개인정보 처리방침')}</Link>
          <Link href={V2_ROUTES.terms}>{t('이용약관')}</Link>
        </nav>
        <div className={styles.languageSelector}>
          <GlobeIcon className={styles.globeIcon} aria-hidden="true" />
          <select aria-label={t("언어")} className={styles.langSelect} value={locale} onChange={(e) => {
            const destination = new URL(window.location.href);
            destination.pathname = localePath(destination.pathname.replace(/^\/(en|ko)(?=\/|$)/, ""), e.target.value);
            window.location.replace(destination.href);
          }}>
            <option value="ko">한국어</option>
            <option value="en">English</option>
          </select>
        </div>
      </div>
      {/* Attribution required by the PUBG developer terms (Community Qualification and Trademark
          Guidelines): the trademark sentence is kept verbatim in English. */}
      <p>
        {t("PUBG Insight는 PUBG: BATTLEGROUNDS 플레이어를 위한 비공식 팬 서비스이며, KRAFTON, Inc. 및 PUBG Corporation과 제휴하거나 후원·보증을 받지 않았습니다. 게임 이미지와 데이터의 권리는 KRAFTON에 있으며 PUBG API를 통해 제공됩니다.")}</p>
      <p lang="en" className={styles.footerTrademark}>
        PUBG, PLAYERUNKNOWN&apos;S BATTLEGROUNDS and all related logos are trademarks of PUBG Corporation or its
        affiliates.
      </p>
      <p className={styles.footerTrademark}>{t('Steam, PlayStation, Xbox 등 그 밖의 상표는 각 권리자의 자산입니다.')}</p>
    </footer>
  );
}

export interface ViewToggleProps {
  view: "scene" | "detail";
  sceneHref: string;
  detailHref: string;
}

/** Global primary ⇄ detail mode switch (`?view=detail`). */
export function ViewToggle({ view, sceneHref, detailHref }: ViewToggleProps) {
    const t = useTranslations();
  // Both views render from data the page already holds, so the switch only rewrites the query string in
  // place (Next keeps useSearchParams in sync) instead of waiting for a server render of the same page.
  const inPlace = (target: "scene" | "detail") => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const url = new URL(window.location.href);
    if (target === "detail") url.searchParams.set("view", "detail");
    else url.searchParams.delete("view");
    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };
  return (
    <nav className={styles.toggle} aria-label={t('보기 방식')} data-v2-tour="view-toggle">
      <Link href={sceneHref} onClick={inPlace("scene")} aria-current={view === "scene" ? "page" : undefined} data-active={view === "scene"} scroll={false}>
        {t("분석")}</Link>
      <Link href={detailHref} onClick={inPlace("detail")} aria-current={view === "detail" ? "page" : undefined} data-active={view === "detail"} scroll={false}>
        {t('세부 통계')}</Link>
    </nav>
  );
}
