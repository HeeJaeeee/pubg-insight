"use client";
import { useRef, useState } from "react";

import type { WeaponRanking } from "@/api/weapons";
import { useTranslations } from "@/i18n/useTranslations";
import { useSceneEntrance } from "@/motion/v2";
import { Stage } from "@/v2/foundation/primitives";
import { WEAPON_CLASS_LABEL } from "@/v2/assets/registry";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { fmt } from "@/v2/model/player";
import { RANKING_CLASSES, rankByClass, type RankedWeapon, type RankingClass } from "@/v2/model/weaponRanking";
import detail from "@/v2/scenes/detail/detail.module.css";
import { SortHeader, useSort, useSorted, type SortColumn } from "@/v2/scenes/detail/sortable";
import lb from "@/v2/scenes/leaderboard/leaderboard.module.css";
import styles from "@/v2/scenes/weapons/weapons.module.css";

const pct = (v: number | null | undefined) => (v == null ? "—" : `${fmt.pct(v)}%`);

export function WeaponsScene({ ranking }: { ranking: WeaponRanking | null | undefined }) {
  const t = useTranslations();
  const scope = useRef<HTMLElement>(null);
  useSceneEntrance(scope, Boolean(ranking?.ready));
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

  const art = (w: RankedWeapon) => w.identity.render ?? w.identity.icon ?? w.identity.hud;
  const podium = rows.slice(0, 3);

  return (
    <section ref={scope} className={lb.scene} aria-labelledby="v2-weapons-title">
      <Stage className={lb.hero} floor={false} vignette={false} spotlight={false}>
        <div className={lb.heroInner}>
          <h1 id="v2-weapons-title" className={lb.title} data-v2-enter>
            {t("무기 랭킹")} <span>{t(WEAPON_CLASS_LABEL[cls])}</span>
          </h1>
          <div className={lb.controls} data-v2-enter>
            <div className={styles.tabs} role="group" aria-label={t("무기 분류")}>
              {RANKING_CLASSES.map((c) => (
                <button key={c} type="button" aria-pressed={c === cls} onClick={() => setCls(c)}>
                  {t(WEAPON_CLASS_LABEL[c])}
                </button>
              ))}
            </div>
            <span className={lb.boardTag}>{t("전 맵 합산")}</span>
          </div>
          {podium.length > 0 ? (
            <ol className={lb.podium} data-v2-enter aria-label={t("상위 3개 무기")}>
              {podium.map((w, i) => (
                <li key={w.identity.id} data-rank={i + 1}>
                  <span className={lb.podiumRank}>#{i + 1}</span>
                  <span className={styles.podiumArt} style={{ gridArea: "img" }}>
                    {art(w) ? <img src={art(w)!.src} alt="" loading="lazy" /> : <UnknownGlyph kind="weapon" size={48} />}
                  </span>
                  <span className={lb.podiumName}>{t(w.identity.name)}</span>
                  <span className={lb.podiumRp}>
                    {pct(w.share)}
                  </span>
                  <span className={lb.podiumMeta}>
                    <span className="v2-facts">
                      <span>{t("사용 비중")}</span>
                      <span>{t("{v0}회 사용", { v0: fmt.int(w.uses) })}</span>
                      <span>{t("사용당 킬")} {w.killsPerUse.toFixed(2)}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </Stage>

      <div className={lb.body}>
        <div className={lb.tools}>
          <span className={lb.meta}>
            {ranking?.ready
              ? t("이 사이트가 수집한 {v0}경기 기준이며 맵과 무관합니다. 사용 횟수 {v1}회 미만 무기는 숨깁니다.", { v0: fmt.int(ranking.matches), v1: ranking.min_uses })
              : t("이 사이트가 수집한 경기 기준이며 맵과 무관합니다.")}
          </span>
        </div>
        {ranking === undefined ? (
          <p className={lb.note} aria-busy="true">
            {t("무기 랭킹을 불러오는 중…")}
          </p>
        ) : ranking === null ? (
          <p className={lb.note}>{t("무기 랭킹을 불러오지 못했습니다.")}</p>
        ) : !ranking.ready ? (
          <p className={lb.note} aria-busy="true">
            {t("무기 통계를 처음 집계하는 중입니다. 몇 분 걸릴 수 있습니다.")}
          </p>
        ) : rows.length === 0 ? (
          <p className={lb.note}>{t("아직 집계된 무기가 없습니다.")}</p>
        ) : (
          <div className={detail.scroll} tabIndex={0} role="region" aria-label={t("무기 {v0}개 목록", { v0: rows.length })}>
            <table className={`${detail.table} ${lb.table}`}>
              <SortHeader columns={columns} sort={sort} onSort={toggle} />
              <tbody>
                {sorted.map((w) => (
                  <tr key={w.identity.id}>
                    <td className={lb.rankCell} data-top={(rank.get(w.identity.id) ?? 99) <= 3 || undefined}>
                      {rank.get(w.identity.id)}
                    </td>
                    <th scope="row">
                      <span className={lb.player}>
                        <span className={detail.thumb}>
                          {art(w) ? <img src={art(w)!.src} alt="" loading="lazy" /> : <UnknownGlyph kind="weapon" size={28} />}
                        </span>
                        <span>
                          {t(w.identity.name)}
                          <small>{t(w.identity.classLabel ?? "—")}</small>
                        </span>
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
        <p className={lb.meta}>{t("사용 비중은 같은 분류 안에서 각 무기를 사용한 기록의 비율입니다. 순위 관련 수치는 설명용이며 무기 성능의 인과를 뜻하지 않습니다.")}</p>
      </div>
    </section>
  );
}
