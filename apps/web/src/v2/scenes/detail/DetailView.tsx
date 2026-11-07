"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useMemo, useState } from "react";

import type {
  AttachmentAnalyticsCollection,
  LifetimeSummary,
  MatchCombat,
  PlayerCombat,
  PlayerMastery,
  RankedSummary,
  RecentMatch,
  SeasonSummary,
  WeaponAnalyticsCollection,
} from "@/api/product";
import { resolveGameMode, resolveMap, resolveRank } from "@/v2/assets/registry";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { buildAttachmentSlots, buildLoadout, fmt, placementBand } from "@/v2/model/player";
import styles from "@/v2/scenes/detail/detail.module.css";
import { ComparePanel, useComparison } from "@/v2/scenes/detail/ComparePanel";
import { PartTable, useRowLimit, WeaponTable, type WeaponExtraColumn } from "@/v2/scenes/detail/WeaponTables";
import { combatWeaponColumns, PlayerCombatPanel } from "@/v2/scenes/combat/PlayerCombat";
import { MasteryPanel, masteryWeaponColumns } from "@/v2/scenes/mastery/MasteryPanel";
import { useLocale } from "next-intl";

export interface DetailViewProps {
  season: SeasonSummary | null | undefined;
  ranked: RankedSummary | null | undefined;
  lifetime: LifetimeSummary | null | undefined;
  matches: readonly RecentMatch[] | null | undefined;
  weapons: WeaponAnalyticsCollection | null | undefined;
  attachmentsFor: (weaponId: string) => AttachmentAnalyticsCollection | null | undefined;
  selectedWeaponId: string | null;
  onSelectWeapon: (weaponId: string) => void;
  matchHref: (matchId: string) => string;
  /** Combat analytics: undefined = loading, null = unavailable. */
  combat?: PlayerCombat | null;
  /** Per-match combat analysis state (selected match + its combat map). */
  combatMatch?: CombatMatchState;
  accountId?: string | null;
  platform: string;
  playerName: string;
  /** Weapon + survival mastery: undefined = loading, null = unavailable. */
  mastery?: PlayerMastery | null;
}

export interface CombatMatchState {
  selectedId: string | null;
  onSelect: (matchId: string) => void;
  data: MatchCombat | null | undefined;
}

type SeasonRow = NonNullable<SeasonSummary["game_modes"]>[number];

/** Match API matchType → Korean prefix ("official" = normal, shown without a prefix). */
const MATCH_TYPE_KO: Readonly<Record<string, string>> = { competitive: "랭크", airoyale: "캐주얼", custom: "사용자 지정", event: "이벤트" };

const pctText = (v: number | null | undefined) => (v == null ? "—" : `${fmt.pct(v)}%`);
const pct = (n: number | null | undefined, d: number | null | undefined) => (n == null || !d ? null : n / d);
const hms = (seconds: number | null | undefined, locale = "ko") => {
  if (seconds == null) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return locale === "en" ? (h ? `${h}h ${m}m` : `${m}m`) : h ? `${h}시간 ${m}분` : `${m}분`;
};
const km = (meters: number | null | undefined) => (meters == null ? "—" : `${(meters / 1000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}km`);

function ModeTable({ caption, rows }: { caption: string; rows: SeasonRow[] }) {
  const locale = useLocale();
    const t = useTranslations();
  const active = rows.filter((r) => (r.rounds_played ?? 0) > 0);
  if (active.length === 0) {
    return (
      <section className={styles.block}>
        <h3 className={styles.blockTitle}>{caption}</h3>
        <p className={styles.empty}>{t('기록이 없습니다.')}</p>
      </section>
    );
  }
  return (
    <section className={styles.block}>
      <h3 className={styles.blockTitle}>{caption}</h3>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{t('모드')}</th>
              <th scope="col">{t('경기')}</th>
              <th scope="col">{t('승리')}</th>
              <th scope="col">{t('승률')}</th>
              <th scope="col">TOP 10</th>
              <th scope="col">K/D</th>
              <th scope="col">{t('킬')}</th>
              <th scope="col">{t('어시스트')}</th>
              <th scope="col">{t('평균 딜량')}</th>
              <th scope="col">{t('헤드샷 킬')}</th>
              <th scope="col">{t('최장 킬')}</th>
              <th scope="col">{t('부활')}</th>
              <th scope="col">{t('생존 시간')}</th>
              <th scope="col">{t('도보')}</th>
              <th scope="col">{t('차량')}</th>
            </tr>
          </thead>
          <tbody>
            {active.map((r) => {
              const rounds = r.rounds_played ?? 0;
              return (
                <tr key={r.game_mode}>
                  <th scope="row">{t(resolveGameMode(r.game_mode).labelKo)}</th>
                  <td>{fmt.int(rounds)}</td>
                  <td>{fmt.int(r.wins)}</td>
                  <td>{pctText(pct(r.wins, rounds))}</td>
                  <td>{pctText(pct(r.top10s, rounds))}</td>
                  <td>{fmt.dec(pct(r.kills, rounds - (r.wins ?? 0)))}</td>
                  <td>{fmt.int(r.kills)}</td>
                  <td>{fmt.int(r.assists)}</td>
                  <td>{fmt.int(pct(r.damage_dealt, rounds))}</td>
                  <td>{fmt.int(r.headshot_kills)}</td>
                  <td>{r.longest_kill == null ? "—" : `${fmt.int(r.longest_kill)}m`}</td>
                  <td>{fmt.int(r.revives)}</td>
                  <td>{hms(r.time_survived, locale)}</td>
                  <td>{km(r.walk_distance)}</td>
                  <td>{km(r.ride_distance)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RankedTable({ ranked }: { ranked: RankedSummary | null | undefined }) {
    const t = useTranslations();
  const rows = (ranked?.game_modes ?? []).filter((m) => (m.rounds_played ?? m.matches_played ?? 0) > 0);
  return (
    <section className={styles.block}>
      <h3 className={styles.blockTitle}>{t('랭크')}</h3>
      {rows.length === 0 ? (
        <p className={styles.empty}>{t('이번 시즌 랭크 기록이 없습니다.')}</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('모드')}</th>
                <th scope="col">{t('티어')}</th>
                <th scope="col">RP</th>
                <th scope="col">{t('최고 RP')}</th>
                <th scope="col">{t('경기')}</th>
                <th scope="col">{t('승리')}</th>
                <th scope="col">TOP 10</th>
                <th scope="col">K/D</th>
                <th scope="col">{t('킬')}</th>
                <th scope="col">{t('어시스트')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const rounds = m.rounds_played ?? m.matches_played ?? 0;
                const rank = resolveRank(m.rank_tier, m.tier);
                return (
                  <tr key={m.game_mode}>
                    <th scope="row">{t(resolveGameMode(m.game_mode).labelKo)}</th>
                    <td>
                      <span className={styles.tier}>
                        {rank.insignia && rank.ranked ? <img src={rank.insignia.src} alt="" width={24} height={24} /> : null}
                        {rank.ranked ? t(rank.labelKo) : t("티어 미확인")}
                      </span>
                    </td>
                    <td>{fmt.int(m.current_rank_point)}</td>
                    <td>{fmt.int(m.best_rank_point)}</td>
                    <td>{fmt.int(rounds)}</td>
                    <td>{fmt.int(m.wins)}</td>
                    <td>{pctText(pct(m.top10s, rounds))}</td>
                    <td>{fmt.dec(pct(m.kills, m.deaths))}</td>
                    <td>{fmt.int(m.kills)}</td>
                    <td>{fmt.int(m.assists)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function DetailView({
  season,
  ranked,
  lifetime,
  matches,
  weapons,
  attachmentsFor,
  selectedWeaponId,
  onSelectWeapon,
  matchHref,
  combat,
  combatMatch,
  accountId,
  platform,
  playerName,
  mastery,
}: DetailViewProps) {
    const locale = useLocale();
    const t = useTranslations();
  const [scope, setScope] = useState<"season" | "lifetime">("season");
  const loadout = useMemo(() => buildLoadout(weapons), [weapons]);
  const allWeapons = [...loadout.combat, ...loadout.utility];
  const weaponId = selectedWeaponId ?? loadout.combat[0]?.identity.id ?? null;
  const selected = allWeapons.find((w) => w.identity.id === weaponId) ?? null;
  const attachments = weaponId ? attachmentsFor(weaponId) : null;
  const slots = useMemo(() => buildAttachmentSlots(attachments ?? null), [attachments]);
  const provenance = weapons?.provenance;
  const matchBox = useRowLimit(10);
  const comparison = useComparison({
    platform,
    playerName,
    accountId: accountId ?? null,
    weapons,
    attachmentsFor,
    loadoutWeapons: allWeapons,
    selectedWeapon: selected,
    onSelectWeapon,
  });
  const weaponExtra: WeaponExtraColumn[] = useMemo(
    () => [...masteryWeaponColumns(mastery), ...combatWeaponColumns(combat)],
    [combat, mastery],
  );

  return (
    <div className={styles.detail} id="detail">
      <section className={styles.block} aria-labelledby="v2-detail-overview">
        <div className={styles.blockHead}>
          <h2 id="v2-detail-overview" className={styles.title}>
            {t("모드별 전적")}</h2>
          <div className={styles.switch} role="group" aria-label={t('기간')}>
            <button type="button" aria-pressed={scope === "season"} onClick={() => setScope("season")}>
              {t("이번 시즌")}</button>
            <button type="button" aria-pressed={scope === "lifetime"} onClick={() => setScope("lifetime")}>
              {t("전체 기간")}</button>
          </div>
        </div>
        <ModeTable
          caption={scope === "season" ? t("이번 시즌 일반전") : t("전체 기간 일반전")}
          rows={(scope === "season" ? season?.game_modes : lifetime?.game_modes) ?? []}
        />
        {scope === "season" ? <RankedTable ranked={ranked} /> : null}
      </section>

      <section className={styles.block} aria-labelledby="v2-detail-matches">
        <h2 id="v2-detail-matches" className={styles.title}>
          {t('최근 경기')}</h2>
        <div ref={matchBox} className={styles.scroll} data-limited="" tabIndex={0} role="region" aria-label={t("최근 경기 {v0}개", { v0: (matches ?? []).length })}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('종료 시각')}</th>
                <th scope="col">{t('순위')}</th>
                <th scope="col">{t('맵')}</th>
                <th scope="col">{t('모드')}</th>
                <th scope="col">{t('킬')}</th>
                <th scope="col">{t('딜량')}</th>
                <th scope="col">{t('어시스트')}</th>
                <th scope="col">{t('생존')}</th>
                <th scope="col">{t('상태')}</th>
                <th scope="col">
                  <span className="v2-sr-only">{t('상세')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(matches ?? []).map((m, i) => (
                <tr key={m.match_id}>
                  <td className={styles.matchCell}>
                    {(() => {
                      // official in-game scene of the map, fading from opaque (left) to clear at the end-time edge
                      const art = m.map_name ? resolveMap(m.map_name).theme ?? resolveMap(m.map_name).selection : undefined;
                      return art ? <img className={styles.matchArt} src={art.src} alt="" loading="lazy" decoding="async" /> : null;
                    })()}
                    <span className={styles.matchIndex}>{i + 1}</span>
                    <span className={styles.matchTime}>
                      {m.ended_at ? new Date(m.ended_at).toLocaleString(locale, { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
                    </span>
                  </td>
                  <td>
                    <span className={styles.place} data-band={placementBand(m.placement)}>
                      {m.placement == null ? "—" : `#${m.placement}`}
                    </span>
                  </td>
                  <td>{m.map_name ? t(resolveMap(m.map_name).nameKo) : "—"}</td>
                  <td>
                    {m.game_mode ? `${t(MATCH_TYPE_KO[m.match_type ?? ""] ?? "")}${MATCH_TYPE_KO[m.match_type ?? ""] ? " " : ""}${t(resolveGameMode(m.game_mode).labelKo)}` : "—"}
                  </td>
                  <td>{fmt.int(m.kills)}</td>
                  <td>{fmt.int(m.damage_dealt)}</td>
                  <td>{fmt.int(m.assists)}</td>
                  <td>{m.time_survived == null ? "—" : t("{v0}분", { v0: Math.floor(m.time_survived / 60) })}</td>
                  <td>{m.state === "ready" ? t("분석 완료") : m.state === "partial" ? t("일부 분석") : m.state === "pending" ? t("수집 중") : t("갱신 대기")}</td>
                  <td>
                    <Link href={matchHref(m.match_id)} prefetch={false} className={styles.rowLink}>
                      {t("경기 보기")}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.block} aria-labelledby="v2-detail-mastery">
        <h2 id="v2-detail-mastery" className={styles.title}>
          {t("마스터리")}</h2>
        <MasteryPanel mastery={mastery} />
      </section>

      <section className={styles.block} aria-labelledby="v2-detail-combat">
        <h2 id="v2-detail-combat" className={styles.title}>
          {t("교전 분석")}</h2>
        <PlayerCombatPanel
          combat={combat}
          matches={matches}
          accountId={accountId}
          selectedMatchId={combatMatch?.selectedId ?? null}
          onSelectMatch={combatMatch?.onSelect}
          matchCombat={combatMatch?.data}
        />
      </section>

      <section className={styles.block} aria-labelledby="v2-detail-weapons" id="loadout">
        <h2 id="v2-detail-weapons" className={styles.title}>
          {t('무기')}</h2>
        <WeaponTable weapons={allWeapons} selectedId={weaponId} onSelect={onSelectWeapon} extra={weaponExtra} compare={{ selected: comparison.state.weaponIds, onToggle: comparison.state.toggleWeapon }} />
      </section>

      <section className={styles.block} aria-labelledby="v2-detail-attachments">
        <h2 id="v2-detail-attachments" className={styles.title}>
          {selected ? t("{v0} 파츠", { v0: selected.identity.name }) : t('파츠')}
        </h2>
        <PartTable
          slots={slots}
          loading={attachments === undefined}
          empty={attachments !== undefined && slots.length === 0}
          compare={{ selected: comparison.state.attachmentIds, onToggle: comparison.state.toggleAttachment }}
        />
      </section>

      <ComparePanel comparison={comparison} platform={platform} accountId={accountId ?? null} validMatchCount={provenance?.valid_match_count} />
      <details className={styles.method}>
        <summary>{t('분석 기준')}</summary>
        <ul>
          <li>
            {t("무기·파츠 기록은 최근 {v0}경기 기준입니다.", { v0: provenance?.valid_match_count ?? "—" })}</li>
          <li>{t('사용 경기: 그 무기로 실제 사격한 경기 수입니다. 소지만 한 경우는 포함하지 않습니다.')}</li>
          <li>{t('공격 횟수: 그 무기로 기록된 공격(발사) 수, 명중 횟수: 그 공격이 다른 플레이어에게 피해를 준 기록 수입니다.')}</li>
          <li>{t('장착 경기: 사격하는 순간 그 파츠가 장착되어 있던 경기 수입니다.')}</li>
          <li>{t('최근 경기 표본이므로 전체 유저 통계가 아닙니다.')}</li>
          {provenance?.updated_at ? <li>{t("마지막 갱신:")}{" "}{new Date(provenance.updated_at).toLocaleString(locale, { timeZone: "Asia/Seoul" })}</li> : null}
        </ul>
      </details>
    </div>
  );
}
