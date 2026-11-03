"use client";
import { useTranslations } from "@/i18n/useTranslations";
import type { PlayerMastery } from "@/api/product";
import { resolveWeapon, survivalNameplate } from "@/v2/assets/registry";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { fmt } from "@/v2/model/player";
import type { WeaponExtraColumn } from "@/v2/scenes/detail/WeaponTables";
import { SortHeader, useSort, useSorted, type SortColumn } from "@/v2/scenes/detail/sortable";
import detail from "@/v2/scenes/detail/detail.module.css";
import styles from "@/v2/scenes/mastery/mastery.module.css";

/** Weapon mastery is capped at level 100 per weapon (PUBG Support, "Weapon Mastery"). */
const WEAPON_MAX_LEVEL = 100;

type WeaponRow = NonNullable<PlayerMastery["weapons"]>[number] & { name: string };

const SURVIVAL_FACTS: { key: string; label: string; value: "average" | "career_best" | "total"; format: (v: number, translate: (text: string, values?: Record<string, number | string>) => string) => string; zeroIsMissing?: boolean }[] = [
  { key: "damageDealt", label: "평균 딜량", value: "average", format: (v) => fmt.int(v) },
  { key: "damageDealt", label: "최고 딜량", value: "career_best", format: (v) => fmt.int(v) },
  { key: "position", label: "평균 순위", value: "average", format: (v) => `#${v.toFixed(1)}`, zeroIsMissing: true },
  { key: "timeSurvived", label: "평균 생존", value: "average", format: (v, t) => t("{v0}분", { v0: Math.floor(v / 60) }) },
  { key: "top10", label: "TOP 10", value: "total", format: (v, t) => t("{v0}회", { v0: v }) },
  { key: "teammatesRevived", label: "팀원 부활", value: "total", format: (v, t) => t("{v0}회", { v0: v }) },
  { key: "healed", label: "평균 회복량", value: "average", format: (v) => fmt.int(v) },
  { key: "distanceTotal", label: "평균 이동", value: "average", format: (v) => `${(v / 1000).toFixed(1)}km` },
  { key: "hotDropLandings", label: "핫드랍 착지", value: "total", format: (v, t) => t("{v0}회", { v0: v }) },
  { key: "throwablesThrown", label: "투척 평균", value: "average", format: (v) => v.toFixed(1) },
];

/** Mastery level column for the detail weapon table. */
export function masteryWeaponColumns(mastery: PlayerMastery | null | undefined): WeaponExtraColumn[] {
  if (!mastery || (mastery.weapons ?? []).length === 0) return [];
  const byId = new Map((mastery.weapons ?? []).map((w) => [w.weapon_item_id, w]));
  return [{ key: "mastery", label: "마스터리 Lv", value: (id) => byId.get(id)?.level ?? null, format: (v) => (v == null ? "—" : `${v}`) }];
}

export function MasteryPanel({ mastery }: { mastery: PlayerMastery | null | undefined }) {
    const t = useTranslations();
  const { sort, toggle } = useSort("mastery");
  const rows: WeaponRow[] = (mastery?.weapons ?? []).map((w) => ({ ...w, name: resolveWeapon(w.weapon_item_id).name }));
  const columns: SortColumn<WeaponRow>[] = [
    { key: "name", label: t("무기"), value: (r) => r.name, firstDir: "asc" },
    { key: "level", label: t("레벨"), value: (r) => r.level },
    { key: "kills", label: t("킬"), value: (r) => r.kills },
    { key: "defeats", label: t("처치(기절 포함)"), value: (r) => r.defeats },
    { key: "damage", label: t("딜량"), value: (r) => r.damage },
    { key: "hs", label: t("헤드샷"), value: (r) => r.headshots },
    { key: "longest", label: t("최장 처치"), value: (r) => r.longest_defeat_m },
    { key: "best", label: t("한 판 최다 킬"), value: (r) => r.most_kills_in_game },
  ];
  const sorted = useSorted(rows, columns, sort);

  if (mastery === undefined) return <p className={styles.note}>{t('마스터리를 불러오는 중…')}</p>;
  if (mastery === null) return <p className={styles.note}>{t('마스터리를 불러오지 못했습니다.')}</p>;

  const survival = mastery.survival;
  const plate = survivalNameplate(survival?.level);
  const stats = survival?.stats ?? {};
  // PUBG sometimes returns 0.0 for every survival stat of an account that clearly has matches; show
  // that as "not provided" instead of a grid of zeros (and never an average position of #0.0).
  const statsMissing = SURVIVAL_FACTS.every((f) => !stats[f.key]?.[f.value]) && (survival?.total_matches_played ?? 0) > 0;

  return (
    <div className={styles.panel}>
      <section className={styles.survival} aria-labelledby="v2-mastery-survival">
        <div className={styles.plate} data-v2-dark="" data-has-plate={Boolean(plate) || undefined}>
          {plate ? <img src={plate.src} alt="" /> : null}
          <div className={styles.plateText}>
            <span id="v2-mastery-survival" className={styles.kicker}>
              {t("생존 마스터리")}</span>
            <span className={styles.level}>
              {survival?.level != null ? (
                <>
                  <small>Lv.</small>
                  {survival.level}
                </>
              ) : (
                "—"
              )}
            </span>
            <span className={`${styles.sub} v2-facts`}>
              <span>{survival?.tier != null ? t("티어 {v0}", { v0: survival.tier }) : t("티어 정보 없음")}</span>
              {survival?.total_matches_played != null ? <span>{t("{v0}경기", { v0: survival.total_matches_played })}</span> : null}
            </span>
          </div>
        </div>
        {statsMissing ? (
          <p className={styles.note}>{t("생존 마스터리 세부 기록은 이번 시즌에 제공되지 않았습니다.")}</p>
        ) : (
          <dl className={styles.facts}>
            {SURVIVAL_FACTS.map((f) => {
              const v = stats[f.key]?.[f.value];
              return (
                <div key={`${f.key}-${f.value}`}>
                  <dt>{t(f.label)}</dt>
                  <dd>{v == null || (f.zeroIsMissing && v === 0) ? "—" : f.format(v, t)}</dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>

      <section aria-labelledby="v2-mastery-weapons" className={styles.weapons}>
        <h3 id="v2-mastery-weapons" className={styles.subTitle}>
          {t("무기 마스터리")}</h3>
        {rows.length === 0 ? (
          <p className={styles.note}>{t('무기 마스터리 기록이 없습니다.')}</p>
        ) : (
          <div className={detail.scroll} data-limited="" style={{ maxHeight: 380 }} tabIndex={0} role="region" aria-label={t("무기 마스터리 {v0}개", { v0: rows.length })}>
            <table className={detail.table}>
              <SortHeader columns={columns} sort={sort} onSort={toggle} />
              <tbody>
                {sorted.map((w) => {
                  const identity = resolveWeapon(w.weapon_item_id);
                  const img = identity.render ?? identity.icon ?? identity.hud;
                  const pct = w.level != null ? Math.min(100, (w.level / WEAPON_MAX_LEVEL) * 100) : 0;
                  return (
                    <tr key={w.weapon_item_id}>
                      <th scope="row">
                        <span className={detail.weaponCell} data-static="">
                          <span className={detail.thumb}>{img ? <img src={img.src} alt="" loading="lazy" /> : <UnknownGlyph kind="weapon" size={28} />}</span>
                          {t(w.name)}
                        </span>
                      </th>
                      <td>
                        <span className={styles.levelCell}>
                          <span className={styles.levelBar} aria-hidden="true">
                            <span style={{ width: `${pct}%` }} />
                          </span>
                          {w.level ?? "—"}
                        </span>
                      </td>
                      <td>{fmt.int(w.kills)}</td>
                      <td>{fmt.int(w.defeats)}</td>
                      <td>{fmt.int(w.damage)}</td>
                      <td>{fmt.int(w.headshots)}</td>
                      <td>{w.longest_defeat_m == null ? "—" : `${fmt.int(w.longest_defeat_m)}m`}</td>
                      <td>{fmt.int(w.most_kills_in_game)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
