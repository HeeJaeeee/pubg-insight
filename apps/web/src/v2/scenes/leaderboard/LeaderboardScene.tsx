"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useMemo, useRef, useState } from "react";

import type { Leaderboard, LeaderboardEntry } from "@/api/product";
import { useSceneEntrance } from "@/motion/v2";
import { resolveRank } from "@/v2/assets/registry";
import { Label, Stage } from "@/v2/foundation/primitives";
import { fmt } from "@/v2/model/player";
import { SortHeader, useSort, useSorted, type SortColumn } from "@/v2/scenes/detail/sortable";
import detail from "@/v2/scenes/detail/detail.module.css";
import styles from "@/v2/scenes/leaderboard/leaderboard.module.css";
import { useLocale } from "next-intl";

export const LEADERBOARD_REGIONS: readonly { group: string; shards: readonly { shard: string; label: string }[] }[] = [
  {
    group: "PC",
    shards: [
      { shard: "pc-as", label: "아시아" },
      { shard: "pc-kakao", label: "카카오" },
      { shard: "pc-sea", label: "동남아" },
      { shard: "pc-na", label: "북미" },
      { shard: "pc-eu", label: "유럽" },
      { shard: "pc-ru", label: "러시아" },
      { shard: "pc-sa", label: "남미" },
    ],
  },
  {
    group: "PlayStation",
    shards: [
      { shard: "psn-na", label: "북미" },
      { shard: "psn-eu", label: "유럽" },
    ],
  },
  {
    group: "Xbox",
    shards: [
      { shard: "xbox-na", label: "북미" },
      { shard: "xbox-eu", label: "유럽" },
      { shard: "xbox-sa", label: "남미" },
    ],
  },
];
/**
 * PUBG ranked is a single squad queue: the official leaderboards endpoint returns the same 500
 * players for every `{gameMode}` path value (verified live on pc-as for squad-fpp / squad / duo-fpp /
 * solo-fpp — only `data.attributes.gameMode` echoes the request). Showing per-mode tabs therefore
 * displayed one board under several labels, so the product exposes exactly one ranked board.
 */
export const LEADERBOARD_MODE = "squad-fpp";
export const LEADERBOARD_MODES = [LEADERBOARD_MODE] as const;
export const LEADERBOARD_BOARD_LABEL = "랭크 스쿼드";

/** "PC 아시아" style label for a shard. */
export function leaderboardRegionLabel(shard: string, translate: (text: string) => string = (text) => text): string {
  for (const g of LEADERBOARD_REGIONS) {
    const s = g.shards.find((x) => x.shard === shard);
    if (s) return `${g.group} ${translate(s.label)}`;
  }
  return shard;
}

/** Player-page platform for a leaderboard shard (pc-kakao → kakao, pc-* → steam). */
export function platformOfShard(shard: string): string {
  if (shard === "pc-kakao") return "kakao";
  if (shard.startsWith("psn-")) return "psn";
  if (shard.startsWith("xbox-")) return "xbox";
  return "steam";
}

const SINGLE_DIVISION = new Set(["Master", "Survivor"]);
/** Registry rank identity (insignia + Korean label) for a leaderboard row. */
export function leaderboardRank(e: LeaderboardEntry) {
  return rankOf(e);
}
function rankOf(e: LeaderboardEntry) {
  if (!e.tier) return resolveRank(null, null);
  return SINGLE_DIVISION.has(e.tier) || !e.sub_tier ? resolveRank(e.tier) : resolveRank(`${e.tier}-${e.sub_tier}`);
}

const PAGE = 100;

export interface LeaderboardSceneProps {
  data: Leaderboard | null | undefined;
  shard: string;
  onChange: (next: { shard?: string }) => void;
  playerHref: (platform: string, playerName: string) => string;
}

export function LeaderboardScene({ data, shard, onChange, playerHref }: LeaderboardSceneProps) {
    const locale = useLocale();
    const t = useTranslations();
  const scope = useRef<HTMLElement>(null);
  // re-run when entries arrive: the podium mounts only then (it stayed hidden before)
  useSceneEntrance(scope, (data?.entries?.length ?? 0) > 0);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const { sort, toggle } = useSort("leaderboard");
  const platform = platformOfShard(shard);

  const columns: SortColumn<LeaderboardEntry>[] = useMemo(
    () => [
      { key: "rank", label: t("순위"), value: (e) => e.rank, firstDir: "asc" },
      { key: "name", label: t("플레이어"), value: (e) => e.player_name, firstDir: "asc" },
      { key: "rp", label: "RP", value: (e) => e.rank_points },
      { key: "games", label: t("경기"), value: (e) => e.games },
      { key: "wins", label: t("승리"), value: (e) => e.wins },
      { key: "winRate", label: t("승률"), value: (e) => (e.games ? (e.wins ?? 0) / e.games : null) },
      { key: "avgKills", label: t("평균 킬"), value: (e) => e.average_kills },
      { key: "dmg", label: t("평균 딜량"), value: (e) => e.average_damage },
      { key: "avgRank", label: t("평균 순위"), value: (e) => e.average_rank, firstDir: "asc" },
    ],
    [],
  );
  const entries = data?.entries ?? [];
  const seasonNo = data?.season_id?.match(/(\d+)$/)?.[1];
  const filtered = query.trim() ? entries.filter((e) => e.player_name.toLowerCase().includes(query.trim().toLowerCase())) : entries;
  const sorted = useSorted(filtered, columns, sort);
  const podium = entries.slice(0, 3);
  const regionLabel = LEADERBOARD_REGIONS.flatMap((g) => g.shards.map((s) => ({ ...s, group: g.group }))).find((s) => s.shard === shard);

  return (
    <section ref={scope} className={styles.scene} aria-labelledby="v2-lb-title">
      <Stage className={styles.hero} floor={false} vignette={false} spotlight={false}>
        <div className={styles.heroInner}>
          <h1 id="v2-lb-title" className={styles.title} data-v2-enter>
            {t("랭킹")}{" "}<span>{regionLabel ? `${regionLabel.group} ${t(regionLabel.label)}` : shard}</span>
          </h1>
          <div className={styles.controls} data-v2-enter>
            <label className={styles.control}>
              <span>{t('지역')}</span>
              <select value={shard} onChange={(e) => onChange({ shard: e.target.value })}>
                {LEADERBOARD_REGIONS.map((g) => (
                  <optgroup key={g.group} label={g.group}>
                    {g.shards.map((s) => (
                      <option key={s.shard} value={s.shard}>
                        {g.group} {t(s.label)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <span className={styles.boardTag}>{t(LEADERBOARD_BOARD_LABEL)}</span>
          </div>
          {podium.length > 0 ? (
            <ol className={styles.podium} data-v2-enter aria-label={t('상위 3명')}>
              {podium.map((e) => {

                const rank = rankOf(e);
                return (
                  <li key={e.account_id} data-rank={e.rank}>
                    <span className={styles.podiumRank}>#{e.rank}</span>
                    {rank.insignia ? <img src={rank.insignia.src} alt="" width={72} height={72} /> : null}
                    <Link href={playerHref(platform, e.player_name)} className={styles.podiumName}>
                      {e.player_name}
                    </Link>
                    <span className={styles.podiumRp}>
                      {fmt.int(e.rank_points)} <small>RP</small>
                    </span>
                    <span className={styles.podiumMeta}>
                      <span className="v2-facts">
                        <span>{rank.ranked ? t(rank.labelKo) : t("티어 정보 없음")}</span>
                        <span>{t('평균 킬')}{' '}{e.average_kills == null ? "—" : e.average_kills.toFixed(2)}</span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>
      </Stage>

      <div className={styles.body}>
        <div className={styles.tools}>
          <label className={styles.search}>
            <span className="v2-sr-only">{t('플레이어 찾기')}</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('랭킹에서 닉네임 찾기')} spellCheck={false} />
          </label>
          <span className={styles.meta}>
            {data
              ? t("시즌 {v0} 갱신 {v1}", { v0: seasonNo ?? "—", v1: new Date(data.updated_at).toLocaleString(locale, { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) })
              : ""}
          </span>
        </div>
        {data === undefined ? (
          <p className={styles.note}>{t('랭킹을 불러오는 중…')}</p>
        ) : data === null ? (
          <p className={styles.note}>{t('랭킹을 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.')}</p>
        ) : entries.length === 0 ? (
          <p className={styles.note}>{seasonNo ? t('시즌 {v0} 랭킹이 아직 없습니다.', { v0: seasonNo }) : t('이 지역에는 이번 시즌 랭킹이 없습니다.')}</p>
        ) : (
          <>
            <div className={detail.scroll}>
              <table className={`${detail.table} ${styles.table}`}>
                <SortHeader columns={columns} sort={sort} onSort={toggle} />
                <tbody>
                  {sorted.slice(0, shown).map((e) => {
                    const rank = rankOf(e);
                    return (
                      <tr key={e.account_id}>
                        <td className={styles.rankCell} data-top={e.rank <= 10 || undefined}>
                          {e.rank}
                        </td>
                        <th scope="row">
                          <Link href={playerHref(platform, e.player_name)} className={styles.player}>
                            {rank.insignia ? <img src={rank.insignia.src} alt="" width={28} height={28} /> : <span className={styles.noInsignia} aria-hidden="true" />}
                            <span>
                              {e.player_name}
                              <small>{rank.ranked ? t(rank.labelKo) : "—"}</small>
                            </span>
                          </Link>
                        </th>
                        <td>{fmt.int(e.rank_points)}</td>
                        <td>{fmt.int(e.games)}</td>
                        <td>{fmt.int(e.wins)}</td>
                        <td>{e.games ? `${fmt.pct((e.wins ?? 0) / e.games)}%` : "—"}</td>
                        <td>{e.average_kills == null ? "—" : e.average_kills.toFixed(2)}</td>
                        <td>{fmt.int(e.average_damage)}</td>
                        <td>{e.average_rank == null ? "—" : `#${e.average_rank.toFixed(1)}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {sorted.length > shown ? (
              <button type="button" className={styles.more} onClick={() => setShown((n) => n + PAGE)}>
                {t("{v0}명 더 보기", { v0: Math.min(PAGE, sorted.length - shown) })}</button>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
