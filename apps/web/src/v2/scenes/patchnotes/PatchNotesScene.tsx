"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";

import type { PatchChange, PatchNote } from "@/api/patchNotes";
import { noticeDate } from "@/v2/scenes/notices/NoticesScene";
import base from "@/v2/scenes/notices/notices.module.css";
import styles from "@/v2/scenes/patchnotes/patchnotes.module.css";

/** Text and a symbol, never colour alone. */
export const DIRECTION_LABEL: Record<PatchChange["direction"], { mark: string; label: string }> = {
  buff: { mark: "▲", label: "버프" },
  nerf: { mark: "▼", label: "너프" },
  adjusted: { mark: "◆", label: "조정" },
  new: { mark: "✚", label: "신규" },
};

function value(c: PatchChange): string {
  return c.before ? `${c.before} → ${c.after}` : c.after;
}

/** Changes grouped by the official section title, in source order. */
function bySection(changes: readonly PatchChange[]): [string, PatchChange[]][] {
  const groups = new Map<string, PatchChange[]>();
  for (const c of changes) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  return [...groups.entries()];
}

export function PatchChanges({ note }: { note: PatchNote }) {
  const t = useTranslations();
  const covered = new Set(note.changes.map((c) => c.group));
  const others = note.sections.filter((s) => !covered.has(s));
  if (note.changes.length === 0 && others.length === 0) {
    return <p className={base.note}>{t("이번 업데이트에는 무기 밸런스 변경이 없습니다．")}</p>;
  }
  return (
    <div className={styles.changes}>
      {bySection(note.changes).map(([section, rows]) => (
        <section key={section} className={styles.section}>
          <h3 className={styles.sectionTitle}>{section}</h3>
          <ul className={styles.rows}>
            {rows.map((c, i) => {
              const d = DIRECTION_LABEL[c.direction];
              return (
                <li key={i} className={styles.row} data-direction={c.direction}>
                  <span className={styles.badge}>
                    <span aria-hidden="true">{d.mark}</span> {t(d.label)}
                  </span>
                  <span className={styles.items}>{c.items.join(", ")}</span>
                  <span className={styles.stat}>{c.stat}</span>
                  <span className={`${styles.value} v2-num`}>{value(c)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {others.length > 0 ? (
        <p className={base.note}>
          {t("그 밖의 변경")}: {others.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

/** Weapon balance changes copied from the official Korean patch notes (rules only, no guessing). */
export function PatchNotesScene({ notes, openId }: { notes: readonly PatchNote[] | null | undefined; openId?: string | null }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <section className={base.page} aria-labelledby="v2-patch-notes-title">
      <header className={base.head}>
        <h1 id="v2-patch-notes-title" className={base.title}>
          {t("패치노트")}
        </h1>
        <p className={base.sub}>{t("업데이트별 무기와 파츠 변경을 공식 공지 수치 그대로 정리했습니다．")}</p>
      </header>
      {notes === undefined ? (
        <p className={base.note} aria-busy="true">
          {t("패치노트를 불러오는 중…")}
        </p>
      ) : notes === null ? (
        <p className={base.note}>{t("패치노트를 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.")}</p>
      ) : notes.length === 0 ? (
        <p className={base.note}>{t("아직 정리된 패치노트가 없습니다．")}</p>
      ) : (
        <ol className={base.list}>
          {notes.map((n, i) => (
            <li key={n.news_id} id={`patch-${n.news_id}`}>
              <details className={base.item} open={openId ? openId === n.news_id : i === 0}>
                <summary>
                  <span className={base.itemTitle}>{t("업데이트 {v0}", { v0: n.version })}</span>
                  <span className={styles.count}>{n.changes.length > 0 ? t("무기 변경 {v0}건", { v0: n.changes.length }) : t("무기 변경 없음")}</span>
                  <time className={base.date} dateTime={n.published_on}>
                    {noticeDate(n.published_on, locale)}
                  </time>
                </summary>
                <div className={styles.body}>
                  <PatchChanges note={n} />
                  <a className={styles.source} href={n.source_url} target="_blank" rel="noopener noreferrer">
                    {t("공지 전문 보기")} ↗
                  </a>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** One-line latest patch for the home screen. */
export function PatchNoteStrip({ note, href }: { note: PatchNote | null | undefined; href: string }) {
  const t = useTranslations();
  const locale = useLocale();
  if (!note) return null;
  const counts = (["buff", "nerf"] as const).map((d) => [d, note.changes.filter((c) => c.direction === d).length] as const);
  return (
    <aside className={base.strip} aria-label={t("최신 패치노트")} data-v2-enter>
      <span className={base.stripTag}>{t("패치")}</span>
      <Link href={href} className={base.stripLink}>
        {t("업데이트 {v0}", { v0: note.version })}
        {counts.map(([d, n]) =>
          n > 0 ? (
            <span key={d} className={styles.stripCount} data-direction={d}>
              {" "}
              {DIRECTION_LABEL[d].mark} {t(DIRECTION_LABEL[d].label)} {n}
            </span>
          ) : null,
        )}
      </Link>
      <time className={base.date} dateTime={note.published_on}>
        {noticeDate(note.published_on, locale)}
      </time>
    </aside>
  );
}
