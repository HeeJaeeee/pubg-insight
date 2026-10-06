"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuthSession } from "@/api/authQuery";
import {
  favoritesQueryOptions,
  historyQueryOptions,
  preferencesQueryOptions,
} from "@/api/account";
import { PlayerSearchForm } from "@/ui/product";
import { AppShell } from "@/ui/navigation";
import styles from "@/app/[locale]/home.module.css";

const HOME_SUBJECT_SRC =
  "/assets/weapons/rich/m416.webp?v=pubg-com-2026-09-24";

export default function HomePage() {
    const t = useTranslations();
  const sessionQuery = useAuthSession();
  const isAuthenticated = Boolean(sessionQuery.data?.session);

  const preferencesQuery = useQuery(preferencesQueryOptions({ enabled: isAuthenticated }));
  const favoritesQuery = useQuery(favoritesQueryOptions({ enabled: isAuthenticated }));
  const historyQuery = useQuery(historyQueryOptions({ enabled: isAuthenticated }));

  const defaultPlayer = preferencesQuery.data?.default_player;
  const favorites = favoritesQuery.data?.items ?? [];
  const recentSearches = historyQuery.data?.items ?? [];

  const utility = isAuthenticated ? (
    <Link href="/account">{t('내 계정')}</Link>
  ) : (
    <div className={styles.accountLinks}>
      <Link href="/login">{t('로그인')}</Link>
      <Link href="/signup" className={styles.primaryAccount}>{t('회원가입')}</Link>
    </div>
  );

  return (
    <AppShell utility={utility}>
      <main id="main-content" tabIndex={-1} className={styles.page}>
        <section className={styles.canvas} aria-labelledby="home-title">
          <div
            className={styles.searchZone}
            data-p18-role="home-search-primary"
          >
            <h1 className={styles.srOnly}>PUBG Insight</h1>
            <div className={styles.searchHeading}>
              <h2 id="home-title">{t('플레이어 검색')}</h2>
              <p>{t('최근 전적에서 실제 사용 무기와 장착 파츠까지.')}</p>
            </div>

            <div className={styles.searchWorkspace}>
              <PlayerSearchForm />
            </div>

            {(defaultPlayer || favorites.length > 0 || recentSearches.length > 0) ? (
              <div className={styles.shortcuts} aria-label={t('빠른 플레이어 이동')}>
                {defaultPlayer?.player_name ? (
                  <div className={styles.shortcutRow}>
                    <span className={styles.shortcutLabel}>{t('기본 플레이어:')}</span>
                    <Link
                      className={styles.shortcut}
                      href={"/players/" + encodeURIComponent(defaultPlayer.platform) + "/" + encodeURIComponent(defaultPlayer.player_name)}
                    >
                      {defaultPlayer.player_name}
                    </Link>
                  </div>
                ) : null}

                {favorites.length > 0 ? (
                  <div className={styles.shortcutRow}>
                    <span className={styles.shortcutLabel}>{t('즐겨찾기:')}</span>
                    {favorites.slice(0, 3).map((item) =>
                      item.player_name ? (
                        <Link
                          className={styles.shortcut}
                          key={"fav-" + item.platform + "-" + item.account_id}
                          href={"/players/" + encodeURIComponent(item.platform) + "/" + encodeURIComponent(item.player_name)}
                        >
                          {item.player_name}
                        </Link>
                      ) : null
                    )}
                  </div>
                ) : null}

                {recentSearches.length > 0 ? (
                  <div className={styles.shortcutRow}>
                    <span className={styles.shortcutLabel}>{t('최근 검색:')}</span>
                    {recentSearches.slice(0, 2).map((item) =>
                      item.player_name ? (
                        <Link
                          className={styles.shortcut}
                          key={"recent-" + item.platform + "-" + item.account_id}
                          href={"/players/" + encodeURIComponent(item.platform) + "/" + encodeURIComponent(item.player_name)}
                        >
                          {item.player_name}
                        </Link>
                      ) : null
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

          </div>

          <figure
            className={styles.subject}
            data-p18-role="home-subject"
            aria-label={t('PUBG Insight 무기 분석 예시')}
          >
            <div className={styles.subjectImageFrame}>
              <img
                className={styles.subjectImage}
                src={HOME_SUBJECT_SRC}
                alt={t('M416 공식 렌더')}
                decoding="async"
                fetchPriority="high"
              />
            </div>
            <figcaption className={styles.subjectCaption}>
              <strong>M416</strong>
              <span>{t('선택한 무기를 중심으로 경기와 파츠를 이어서 봅니다.')}</span>
            </figcaption>
          </figure>
        </section>
      </main>
    </AppShell>
  );
}
