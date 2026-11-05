"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";

import type { Notice } from "@/api/notices";
import styles from "@/v2/scenes/notices/notices.module.css";

export const noticeDate = (iso: string | null | undefined, locale = "ko") =>
  iso ? new Date(iso).toLocaleDateString(locale, { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" }) : "";

/** Public notice list. Bodies are plain text (rendered as text, never as HTML). */
export function NoticesScene({ notices, openId }: { notices: readonly Notice[] | null | undefined; openId?: string | null }) {
    const t = useTranslations();
  const locale = useLocale();
  return (
    <section className={styles.page} aria-labelledby="v2-notices-title">
      <header className={styles.head}>
        <h1 id="v2-notices-title" className={styles.title}>
          {t('공지사항')}</h1>
        {locale === "en" ? <p className={styles.sub}>Notices are available in Korean only.</p> : null}
      </header>
      {notices === undefined ? (
        <p className={styles.note} aria-busy="true">
          {t("공지사항을 불러오는 중…")}</p>
      ) : notices === null ? (
        <p className={styles.note}>{t('공지사항을 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.')}</p>
      ) : notices.length === 0 ? (
        <p className={styles.note}>{t('등록된 공지사항이 없습니다.')}</p>
      ) : (
        <ol className={styles.list}>
          {notices.map((n, i) => (
            <li key={n.notice_id} id={`notice-${n.notice_id}`}>
              <details className={styles.item} open={openId ? openId === n.notice_id : i === 0}>
                <summary>
                  {n.pinned ? <span className={styles.pin}>{t('고정')}</span> : null}
                  <span className={styles.itemTitle}>{t(n.title)}</span>
                  <time className={styles.date} dateTime={n.published_at ?? undefined}>
                    {noticeDate(n.published_at, locale)}
                  </time>
                </summary>
                <div className={styles.body}>{n.body}</div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** One-line latest notice for the home screen. */
export function NoticeStrip({ notice, href }: { notice: Notice | null | undefined; href: string }) {
    const t = useTranslations();
  const locale = useLocale();
  if (!notice) return null;
  return (
    <aside className={`${styles.strip} ${styles.stripFirst}`} aria-label={t('최신 공지사항')}>
      <span className={styles.stripTag}>{t("공지")}</span>
      <Link href={href} className={styles.stripLink}>
        {t(notice.title)}
      </Link>
      <time className={styles.date} dateTime={notice.published_at ?? undefined}>
        {noticeDate(notice.published_at, locale)}
      </time>
    </aside>
  );
}
