"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";

import type { PatchChange, PatchNote } from "@/api/patchNotes";
import { patchItemMatchesWeapon, resolveWeapon, weaponIdsForPatchItem } from "@/v2/assets/registry";
import { patchStat, patchValue } from "@/v2/model/patchText";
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

function value(c: PatchChange, locale: string): string {
  return patchValue(c.before ? `${c.before} → ${c.after}` : c.after, locale);
}

export interface WeaponChanges {
  id: string;
  rows: { change: PatchChange; shared: boolean }[];
}

/**
 * Changes grouped per weapon, in order of first appearance. A class token ("LMG") puts the change on every
 * weapon of the class and marks it `shared`; changes that name no known weapon (parts, modes) stay `rest`.
 */
export function groupByWeapon(changes: readonly PatchChange[]): { weapons: WeaponChanges[]; rest: PatchChange[] } {
  const byId = new Map<string, WeaponChanges>();
  const rest: PatchChange[] = [];
  for (const change of changes) {
    const hits = new Map<string, boolean>();
    for (const item of change.items) {
      const ids = weaponIdsForPatchItem(item);
      for (const id of ids) hits.set(id, (hits.get(id) ?? false) || ids.length > 1);
    }
    if (hits.size === 0) {
      rest.push(change);
      continue;
    }
    for (const [id, shared] of hits) {
      const entry = byId.get(id) ?? { id, rows: [] };
      entry.rows.push({ change, shared });
      byId.set(id, entry);
    }
  }
  return { weapons: [...byId.values()], rest };
}

const MAX_ARROWS = 3;

/** Buff / nerf arrows for a weapon: one per change (up to three each), ▲ before ▼; neutral changes only when nothing else. */
export function directionArrows(rows: readonly { change: PatchChange }[]): { mark: string; direction: PatchChange["direction"] }[] {
  const count = (d: PatchChange["direction"]) => rows.filter((r) => r.change.direction === d).length;
  const out: { mark: string; direction: PatchChange["direction"] }[] = [];
  for (const d of ["buff", "nerf"] as const) for (let i = 0; i < Math.min(MAX_ARROWS, count(d)); i++) out.push({ mark: DIRECTION_LABEL[d].mark, direction: d });
  if (out.length === 0) for (const d of ["new", "adjusted"] as const) if (count(d) > 0) out.push({ mark: DIRECTION_LABEL[d].mark, direction: d });
  return out;
}

function WeaponCard({ entry }: { entry: WeaponChanges }) {
  const t = useTranslations();
  const locale = useLocale();
  const w = resolveWeapon(entry.id);
  const image = w.render ?? w.icon;
  const arrows = directionArrows(entry.rows);
  const tally = (["buff", "nerf", "new", "adjusted"] as const)
    .map((d) => [d, entry.rows.filter((r) => r.change.direction === d).length] as const)
    .filter(([, n]) => n > 0)
    .map(([d, n]) => `${t(DIRECTION_LABEL[d].label)} ${n}`)
    .join(", ");
  return (
    <li className={styles.weapon}>
      <div className={styles.art}>
        {image ? <img src={image.src} alt="" loading="lazy" decoding="async" /> : null}
        <span className={styles.arrows} role="img" aria-label={tally}>
          {arrows.map((a, i) => (
            <span key={i} data-direction={a.direction} aria-hidden="true">
              {a.mark}
            </span>
          ))}
        </span>
      </div>
      <h3 className={styles.weaponName}>
        {t(w.name)}
        {w.classLabel ? <span className={styles.weaponClass}>{t(w.classLabel)}</span> : null}
      </h3>
      <ul className={styles.lines}>
        {entry.rows.map(({ change: c, shared }, i) => (
          <li key={i} data-direction={c.direction}>
            <span className={styles.mark} aria-hidden="true">
              {DIRECTION_LABEL[c.direction].mark}
            </span>
            <span className={styles.stat}>
              {patchStat(c.stat, locale)}
              {shared ? <span className={styles.shared}>{t("계열 공통")}</span> : null}
            </span>
            <span className={`${styles.value} v2-num`}>
              <span className="v2-sr-only">{t(DIRECTION_LABEL[c.direction].label)} </span>
              {value(c, locale)}
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}

export function PatchChanges({ note }: { note: PatchNote }) {
  const t = useTranslations();
  const locale = useLocale();
  const covered = new Set(note.changes.map((c) => c.group));
  const others = note.sections.filter((s) => !covered.has(s));
  if (note.changes.length === 0 && others.length === 0) {
    return <p className={base.note}>{t("이번 업데이트에는 무기 밸런스 변경이 없습니다．")}</p>;
  }
  const { weapons, rest } = groupByWeapon(note.changes);
  return (
    <div className={styles.changes}>
      {weapons.length > 0 ? (
        <ul className={styles.weaponGrid} aria-label={t("무기별 변경")}>
          {weapons.map((entry) => (
            <WeaponCard key={entry.id} entry={entry} />
          ))}
        </ul>
      ) : null}
      {rest.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t("그 밖의 변경")}</h3>
          <ul className={styles.rows}>
            {rest.map((c, i) => {
              const d = DIRECTION_LABEL[c.direction];
              return (
                <li key={i} className={styles.row} data-direction={c.direction}>
                  <span className={styles.badge}>
                    <span aria-hidden="true">{d.mark}</span> {t(d.label)}
                  </span>
                  <span className={styles.items}>{c.items.map((item) => patchStat(item, locale)).join(", ")}</span>
                  <span className={styles.stat}>{patchStat(c.stat, locale)}</span>
                  <span className={`${styles.value} v2-num`}>{value(c, locale)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      {others.length > 0 ? (
        <p className={base.note}>
          {t("그 밖의 변경")}: {others.map((o) => patchStat(o, locale)).join(", ")}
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
    <aside className={base.strip} aria-label={t("최신 패치노트")}>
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

/** A patch older than this is history, not a current change worth flagging on a loadout. */
const BADGE_MAX_AGE_DAYS = 60;

/**
 * The weapon's direction in the newest patch that changed any weapon (patches without weapon changes are skipped),
 * only while that patch is recent. A weapon that patch left alone gets no badge, even if an older patch changed it.
 */
export function latestPatchFor(
  weaponId: string,
  notes: readonly PatchNote[] | null | undefined,
  now: number = Date.now(),
): { note: PatchNote; direction: PatchChange["direction"] } | null {
  const note = (notes ?? []).find((n) => n.changes.some((c) => c.items.some((item) => weaponIdsForPatchItem(item).length > 0)));
  if (note && now - new Date(note.published_on).getTime() <= BADGE_MAX_AGE_DAYS * 86_400_000) {
    const hits = note.changes.filter((c) => c.items.some((item) => patchItemMatchesWeapon(item, weaponId)));
    if (hits.length === 0) return null;
    // neutral changes (spawn rates etc.) do not dilute a clear buff or nerf; buff + nerf reads as "adjusted"
    const dirs = new Set(hits.map((c) => c.direction));
    const direction: PatchChange["direction"] = dirs.has("new")
      ? "new"
      : dirs.has("buff") && dirs.has("nerf")
        ? "adjusted"
        : dirs.has("buff")
          ? "buff"
          : dirs.has("nerf")
            ? "nerf"
            : "adjusted";
    return { note, direction };
  }
  return null;
}

/** Loadout nameplate badge, e.g. "▼ 43.1 너프", linking to that update's rows. */
export function PatchBadge({ weaponId, notes, href }: { weaponId: string; notes: readonly PatchNote[] | null | undefined; href: (newsId: string) => string }) {
  const t = useTranslations();
  const hit = latestPatchFor(weaponId, notes);
  if (!hit) return null;
  const d = DIRECTION_LABEL[hit.direction];
  return (
    <Link href={href(hit.note.news_id)} className={styles.patchBadge} data-direction={hit.direction}>
      <span aria-hidden="true">{d.mark}</span> {hit.note.version} {t(d.label)}
    </Link>
  );
}


export interface WeaponPatchAlert {
  weaponId: string;
  name: string;
  matches: number;
  direction: PatchChange["direction"];
  version: string;
  newsId: string;
}

/** The member's most used weapons that a recent patch changed (most used first, at most `limit`). */
export function weaponPatchAlerts(
  weapons: readonly { weapon_item_id: string; usage_match_count: number }[] | null | undefined,
  notes: readonly PatchNote[] | null | undefined,
  limit = 3,
  now: number = Date.now(),
): WeaponPatchAlert[] {
  const out: WeaponPatchAlert[] = [];
  const used = [...(weapons ?? [])].filter((w) => w.usage_match_count > 0).sort((a, b) => b.usage_match_count - a.usage_match_count);
  for (const w of used) {
    const id = resolveWeapon(w.weapon_item_id).id;
    if (out.some((o) => o.weaponId === id)) continue;
    const hit = latestPatchFor(id, notes, now);
    if (!hit) continue;
    out.push({ weaponId: id, name: resolveWeapon(id).name, matches: w.usage_match_count, direction: hit.direction, version: hit.note.version, newsId: hit.note.news_id });
    if (out.length >= limit) break;
  }
  return out;
}

/** Home strip for members: "your" weapons the latest patches changed. */
export function WeaponPatchAlertStrip({ alerts, href }: { alerts: readonly WeaponPatchAlert[]; href: (newsId: string) => string }) {
  const t = useTranslations();
  if (alerts.length === 0) return null;
  return (
    <aside className={base.strip} aria-label={t("내 무기 패치 알림")}>
      <span className={base.stripTag}>{t("내 무기")}</span>
      {alerts.map((a) => {
        const d = DIRECTION_LABEL[a.direction];
        return (
          <Link key={a.weaponId} href={href(a.newsId)} className={styles.patchBadge} data-direction={a.direction}>
            <span aria-hidden="true">{d.mark}</span> {t(a.name)} {a.version} {t(d.label)}
          </Link>
        );
      })}
    </aside>
  );
}
