"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useMemo, useState } from "react";

import type { MatchCombat as MatchCombatData, PlayerCombat, RecentMatch } from "@/api/product";
import { resolveDamageCauser, resolveMap } from "@/v2/assets/registry";
import { fmt, placementBand } from "@/v2/model/player";
import type { WeaponExtraColumn } from "@/v2/scenes/detail/WeaponTables";
import { CombatMap, MapLegend } from "@/v2/scenes/combat/CombatMap";
import styles from "@/v2/scenes/combat/combat.module.css";
import { clock, MatchCombat } from "@/v2/scenes/combat/MatchCombat";
import { useLocale } from "next-intl";

export const CAUSE_KO: Readonly<Record<string, string>> = {
  gun: "총기",
  explosion: "폭발물",
  bluezone: "블루존",
  vehicle: "차량",
  fall: "낙하",
  melee: "근접",
  bleed: "출혈(기절 후)",
  drown: "익사",
  other: "기타",
};

const pct = (v: number | null | undefined) => (v == null ? "—" : `${fmt.pct(v)}%`);
const meters = (v: number | null | undefined) => (v == null ? "—" : `${fmt.int(v)}m`);

/** Per-weapon combat columns for the detail weapon table (keyed by weapon item id). */
export function combatWeaponColumns(combat: PlayerCombat | null | undefined): WeaponExtraColumn[] {
  if (!combat || combat.analyzed_match_count === 0) return [];
  const byWeapon = new Map<string, { kills: number; hs: number; dist: number | null; longest: number | null }>();
  for (const w of combat.weapons ?? []) {
    const id = resolveDamageCauser(w.damage_causer).weaponId;
    if (!id) continue;
    byWeapon.set(id, { kills: w.kills, hs: w.headshot_kills, dist: w.average_kill_distance_m ?? null, longest: w.longest_kill_m ?? null });
  }
  return [
    {
      key: "hsRate",
      label: "헤드샷 킬 비율",
      value: (id) => {
        const w = byWeapon.get(id);
        return w && w.kills ? w.hs / w.kills : null;
      },
      format: pct,
    },
    { key: "killDist", label: "평균 킬 거리", value: (id) => byWeapon.get(id)?.dist, format: meters },
    { key: "longest", label: "최장 킬", value: (id) => byWeapon.get(id)?.longest, format: meters },
  ];
}

function Bars({ rows, tone }: { rows: { label: string; value: number }[]; tone?: "danger" }) {
    const t = useTranslations();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={styles.bars}>
      {rows.map((r) => (
        <li key={r.label}>
          <span>{t(r.label)}</span>
          <span className={styles.bar} data-tone={tone} aria-hidden="true">
            <span style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span>{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

type HeatLayer = "landing" | "kill" | "death";

/**
 * Detail-mode combat analytics over recent matches: combat facts, kill-distance and death-cause
 * breakdowns, rivals, and a per-map heatmap of landings, kill spots and death spots.
 */
export interface PlayerCombatPanelProps {
  combat: PlayerCombat | null | undefined;
  /** Recent matches (labels for the per-match picker). */
  matches?: readonly RecentMatch[] | null;
  accountId?: string | null;
  selectedMatchId?: string | null;
  onSelectMatch?: (matchId: string) => void;
  /** Combat map of the selected match: undefined = loading, null = unavailable. */
  matchCombat?: MatchCombatData | null;
}

type PanelMode = "match" | "total";

/** Per-match combat analysis (default) or the recent-match aggregate. */
export function PlayerCombatPanel({ combat, matches, accountId, selectedMatchId, onSelectMatch, matchCombat }: PlayerCombatPanelProps) {
    const locale = useLocale();
    const t = useTranslations();
  const [mode, setMode] = useState<PanelMode>("match");
  const list = matches ?? [];
  const selected = selectedMatchId ?? list[0]?.match_id ?? null;
  const analyzed = useMemo(() => new Set((combat?.matches ?? []).map((m) => m.match_id)), [combat]);
  return (
    <div className={styles.combatSide}>
      <div className={styles.layers} role="tablist" aria-label={t('교전 분석 보기')}>
        <button type="button" role="tab" aria-selected={mode === "match"} aria-pressed={mode === "match"} onClick={() => setMode("match")}>
          {t("경기별 분석")}</button>
        <button type="button" role="tab" aria-selected={mode === "total"} aria-pressed={mode === "total"} onClick={() => setMode("total")}>
          {t("최근 {v0}경기 누적", { v0: combat?.sample_size ?? list.length })}</button>
      </div>
      {mode === "match" ? (
        list.length === 0 ? (
          <p className={styles.mapEmpty}>{t('최근 경기가 없습니다.')}</p>
        ) : (
          <>
            <ol className={styles.matchPicker} aria-label={t('분석할 경기')}>
              {list.map((m, i) => {

                const map = m.map_name ? resolveMap(m.map_name) : null;
                const thumb = map?.selection ?? map?.theme ?? map?.art;
                const when = m.ended_at
                  ? new Date(m.ended_at).toLocaleString(locale, { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
                  : t("{v0}번째", { v0: i + 1 });
                return (
                  <li key={m.match_id}>
                    <button
                      type="button"
                      aria-pressed={m.match_id === selected}
                      onClick={() => onSelectMatch?.(m.match_id)}
                      data-analyzed={analyzed.has(m.match_id) || undefined}
                    >
                      {thumb ? <img src={thumb.src} alt="" loading="lazy" /> : null}
                      <span className={styles.pickPlace} data-band={placementBand(m.placement)}>
                        {m.placement == null ? "—" : `#${m.placement}`}
                      </span>
                      <span className={styles.pickMeta}>
                        {map?.known ? t(map.nameKo) : t("맵 확인 중")}
                        <small>
                          <span className={styles.pickRoll}>
                            <span>{when}</span>
                            {m.kills != null ? <span>{t("{v0}킬", { v0: m.kills })}</span> : null}
                          </span>
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <MatchCombat key={selected ?? "none"} combat={matchCombat} accountId={accountId ?? combat?.account_id ?? null} />
          </>
        )
      ) : (
        <CombatAggregate combat={combat} />
      )}
    </div>
  );
}

function CombatAggregate({ combat }: { combat: PlayerCombat | null | undefined }) {
    const t = useTranslations();
  const byMap = useMemo(() => {
    const groups = new Map<string, NonNullable<PlayerCombat["matches"]>>();
    for (const m of combat?.matches ?? []) {
      const key = m.map_name ?? "";
      if (!resolveMap(key).worldSize) continue;
      groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [combat]);
  const [mapKey, setMapKey] = useState<string | null>(null);
  const [layers, setLayers] = useState<Record<HeatLayer, boolean>>({ landing: true, kill: true, death: true });

  if (combat === undefined) return <p className={styles.pending} role="status" aria-busy="true">{t('교전 분석을 불러오는 중…')}</p>;
  if (combat === null) return <p className={styles.pending}>{t('교전 분석을 불러오지 못했습니다.')}</p>;
  if (combat.analyzed_match_count === 0) {
    return <p className={styles.pending}>{t('최근 경기의 위치 기록을 분석하는 중입니다. 경기별로 순서대로 채워집니다.')}</p>;
  }

  const active = byMap.find(([k]) => k === mapKey) ?? byMap[0];
  const heat = (active?.[1] ?? []).flatMap((m) => [
    ...(layers.landing && m.landing ? [{ at: m.landing, variant: "landing" as const }] : []),
    ...(layers.kill ? (m.kills ?? []).map((p) => ({ at: p, variant: "kill" as const })) : []),
    ...(layers.death ? (m.deaths ?? []).map((p) => ({ at: p, variant: "death" as const })) : []),
  ]);

  return (
    <div className={styles.combatSide}>
      {combat.state !== "ready" ? (
        <p className={styles.mapEmpty}>
          {t("최근 {v0}경기 중 {v1}경기 분석 완료", { v0: combat.sample_size, v1: combat.analyzed_match_count })}</p>
      ) : null}
      <dl className={styles.facts}>
        <div>
          <dt>{t('킬 / 기절 / 사망')}</dt>
          <dd>
            {combat.kills} / {combat.knocks} / {combat.deaths}
          </dd>
        </div>
        <div>
          <dt>{t('헤드샷 킬 비율')}</dt>
          <dd>{pct(combat.headshot_kill_rate)}</dd>
        </div>
        <div>
          <dt>{t('평균 킬 거리')}</dt>
          <dd>{meters(combat.average_kill_distance_m)}</dd>
        </div>
        <div>
          <dt>{t('최장 킬 거리')}</dt>
          <dd>{meters(combat.longest_kill_m)}</dd>
        </div>
        <div>
          <dt>{t('평균 첫 킬 시각')}</dt>
          <dd>{clock(combat.average_first_kill_seconds)}</dd>
        </div>
        <div>
          <dt>{t('평균 사망 시각')}</dt>
          <dd>{clock(combat.average_death_seconds)}</dd>
        </div>
        <div>
          <dt>{t('분석 경기')}</dt>
          <dd>
            {combat.analyzed_match_count} / {combat.sample_size}
          </dd>
        </div>
      </dl>

      <div className={styles.analytics}>
        <section className={styles.combatSide} aria-labelledby="v2-combat-dist">
          <h3 id="v2-combat-dist" className={styles.subTitle}>
            {t("킬 거리 분포")}</h3>
          <Bars rows={(combat.distance_bands ?? []).map((b) => ({ label: b.label, value: b.kills }))} />
          <h3 className={styles.subTitle}>{t('사망 원인')}</h3>
          {(combat.death_causes ?? []).length === 0 ? (
            <p className={styles.mapEmpty}>{t('사망 기록이 없습니다.')}</p>
          ) : (
            <Bars
              tone="danger"
              rows={(combat.death_causes ?? []).slice(0, 6).map((c) => ({
                label: c.category === "gun" ? resolveDamageCauser(c.damage_causer).name : CAUSE_KO[c.category] ?? c.category,
                value: c.count,
              }))}
            />
          )}
          <div className={styles.analytics}>
            <div className={styles.combatSide}>
              <h3 className={styles.subTitle}>{t('가장 많이 처치한 적')}</h3>
              <ul className={styles.opponents}>
                {(combat.victims ?? []).length === 0 ? <li>—</li> : null}
                {(combat.victims ?? []).map((o) => (
                  <li key={o.account_id}>
                    <span>{o.player_name}</span>
                    <b>{t("{v0}회", { v0: o.count })}</b>
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.combatSide}>
              <h3 className={styles.subTitle}>{t('나를 가장 많이 처치한 적')}</h3>
              <ul className={styles.opponents}>
                {(combat.killers ?? []).length === 0 ? <li>—</li> : null}
                {(combat.killers ?? []).map((o) => (
                  <li key={o.account_id}>
                    <span>{o.player_name}</span>
                    <b>{t("{v0}회", { v0: o.count })}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={styles.combatSide} aria-labelledby="v2-combat-heat">
          <h3 id="v2-combat-heat" className={styles.subTitle}>
            {t("맵별 착지·킬·사망 위치")}</h3>
          {byMap.length === 0 ? (
            <p className={styles.mapEmpty}>{t('위치를 표시할 수 있는 경기가 없습니다.')}</p>
          ) : (
            <>
              <div className={styles.mapTabs} role="group" aria-label={t('맵 선택')}>
                {byMap.map(([k, list]) => (
                  <button key={k} type="button" aria-pressed={active?.[0] === k} onClick={() => setMapKey(k)}>
                    {t(resolveMap(k).nameKo)} {list.length}
                  </button>
                ))}
              </div>
              <div className={styles.layers} role="group" aria-label={t('히트맵 레이어')}>
                {(["landing", "kill", "death"] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={layers[l]} onClick={() => setLayers((s) => ({ ...s, [l]: !s[l] }))}>
                    {l === "landing" ? t("착지") : l === "kill" ? t('킬') : t('사망')}
                  </button>
                ))}
              </div>
              <CombatMap
                mapName={active?.[0]}
                heat={heat}
                focus={false}
                label={t("{v0} {v1}경기의 착지·킬·사망 위치", { v0: t(resolveMap(active?.[0] ?? "").nameKo), v1: active?.[1].length ?? 0 })}
              />
              <MapLegend
                items={[
                  { variant: "landing", label: t("착지") },
                  { variant: "kill", label: t("킬 위치") },
                  { variant: "death", label: t("사망 위치") },
                ]}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
