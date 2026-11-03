"use client";
import { useState } from "react";

import type { WeaponRanking } from "@/api/weapons";
import { useTranslations } from "@/i18n/useTranslations";
import { WEAPON_CLASS_LABEL } from "@/v2/assets/registry";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { fmt } from "@/v2/model/player";
import { RANKING_CLASSES, rankByClass, type RankedWeapon, type RankingClass } from "@/v2/model/weaponRanking";
import detail from "@/v2/scenes/detail/detail.module.css";
import { SortHeader, useSort, useSorted, type SortColumn } from "@/v2/scenes/detail/sortable";
import base from "@/v2/scenes/notices/notices.module.css";
import styles from "@/v2/scenes/weapons/weapons.module.css";

const pct = (v: number | null | undefined) => (v == null ? "—" : `${fmt.pct(v)}%`);

export function WeaponsScene({ ranking }: { ranking: WeaponRanking | null | undefined }) {
  const t = useTranslations();
  const [cls, setCls] = useState<RankingClass>("AR");
  const { sort, toggle } = useSort(`weapon-ranking-${cls}`);
  const rows = ranking ? rankByClass(ranking.items ?? [])[cls] : [];
  const rank = new Map(rows.map((w, i) => [w.identity.id, i + 1]));
  const columns: SortColumn<RankedWeapon>[] = [
    { key: "rank", label: "#", value: (w) => rank.get(w.identity.id), firstDir: "asc" },
    { key: "name", label: t("무기"), value: (w) => w.identity.name, firstDir: "asc", rowHeader: true },
    { key: "share", label: t("사용 비중"), value: (w) => w.share },
    { key: "uses", label: t("사용 횟수"), value: (w) => w.uses },
    { key: "kpu", label: t("사용당 킬"), value: (w) => w.killsPerUse },
    { key: "dpu", label: t("사용당 딜량"), value: (w) => w.damagePerUse },
    { key: "place", label: t("사용 시 평균 순위"), value: (w) => w.averagePlacement, firstDir: "asc" },
    { key: "top10", label: t("사용 시 TOP 10"), value: (w) => w.top10Rate },
  ];
  const sorted = useSorted(rows, columns, sort);
  const top = rows[0]?.share || 1;

  return (
    <section className={base.page} aria-labelledby="v2-weapons-title">
      <header className={base.head}>
        <h1 id="v2-weapons-title" className={base.title}>
          {t("무기 랭킹")}
        </h1>
        <p className={base.sub}>
          {ranking
            ? t("이 사이트가 수집한 {v0}경기 기준이며 맵과 무관합니다. 사용 횟수 {v1}회 미만 무기는 숨깁니다.", { v0: fmt.int(ranking.matches), v1: ranking.min_uses })
            : t("이 사이트가 수집한 경기 기준이며 맵과 무관합니다.")}
        </p>
      </header>
      <div className={styles.tabs} role="group" aria-label={t("무기 분류")}>
        {RANKING_CLASSES.map((c) => (
          <button key={c} type="button" aria-pressed={c === cls} onClick={() => setCls(c)}>
            {t(WEAPON_CLASS_LABEL[c])}
          </button>
        ))}
      </div>
      {ranking === undefined ? (
        <p className={base.note} aria-busy="true">
          {t("무기 랭킹을 불러오는 중…")}
        </p>
      ) : ranking === null ? (
        <p className={base.note}>{t("무기 랭킹을 불러오지 못했습니다.")}</p>
      ) : !ranking.ready ? (
        <p className={base.note} aria-busy="true">
          {t("무기 통계를 처음 집계하는 중입니다. 몇 분 걸릴 수 있습니다.")}
        </p>
      ) : rows.length === 0 ? (
        <p className={base.note}>{t("아직 집계된 무기가 없습니다.")}</p>
      ) : (
        <div className={detail.scroll} tabIndex={0} role="region" aria-label={t("무기 {v0}개 목록", { v0: rows.length })}>
          <table className={detail.table}>
            <SortHeader columns={columns} sort={sort} onSort={toggle} />
            <tbody>
              {sorted.map((w) => (
                <tr key={w.identity.id}>
                  <td className="v2-num">{rank.get(w.identity.id)}</td>
                  <th scope="row">
                    <span className={detail.weaponCell} data-static="">
                      <span className={detail.thumb}>
                        {w.identity.render ?? w.identity.icon ?? w.identity.hud ? (
                          <img src={(w.identity.render ?? w.identity.icon ?? w.identity.hud)!.src} alt="" loading="lazy" />
                        ) : (
                          <UnknownGlyph kind="weapon" size={28} />
                        )}
                      </span>
                      {t(w.identity.name)}
                    </span>
                  </th>
                  <td>
                    <span className={styles.share}>
                      <span className={styles.bar} aria-hidden="true">
                        <span style={{ width: `${Math.max(2, (w.share / top) * 100)}%` }} />
                      </span>
                      {pct(w.share)}
                    </span>
                  </td>
                  <td>{fmt.int(w.uses)}</td>
                  <td>{w.killsPerUse.toFixed(2)}</td>
                  <td>{fmt.int(w.damagePerUse)}</td>
                  <td>{fmt.place(w.averagePlacement)}</td>
                  <td>{pct(w.top10Rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={base.note}>{t("사용 비중은 같은 분류 안에서 각 무기를 사용한 기록의 비율입니다. 순위 관련 수치는 설명용이며 무기 성능의 인과를 뜻하지 않습니다.")}</p>
    </section>
  );
}
