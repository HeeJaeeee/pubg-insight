"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import { useId, useState, type FormEvent } from "react";

import type { Leaderboard } from "@/api/product";
import { Label } from "@/v2/foundation/primitives";
import { fmt } from "@/v2/model/player";
import { FavoriteChips } from "@/v2/shell/FavoriteChips";
import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import { LEADERBOARD_BOARD_LABEL, leaderboardRank, leaderboardRegionLabel, platformOfShard } from "@/v2/scenes/leaderboard/LeaderboardScene";
import styles from "@/v2/scenes/home/hub.module.css";
import { useRouter } from "@/i18n/navigation";

export interface HomeLeaderboard {
  /** undefined = loading, null = unavailable. */
  data: Leaderboard | null | undefined;
  shard: string;
  /** Full leaderboard page for the current shard. */
  href: string;
  playerHref: (platform: string, playerName: string) => string;
}

export interface CompareTarget {
  platform: string;
  playerName: string;
}

export interface HomeHubProps {
  leaderboard?: HomeLeaderboard;
  compareHref?: (targets: CompareTarget[]) => string;
}

const TOP = 5;

/** Home-screen entry points reachable before any search: ranked leaderboard preview + player comparison. */
export function HomeHub({ leaderboard, compareHref }: HomeHubProps) {
    const t = useTranslations();
  if (!leaderboard && !compareHref) return null;
  return (
    <section className={styles.hub} aria-label={t('랭킹과 플레이어 비교')} data-v2-enter>
      {leaderboard ? <LeaderboardPreview {...leaderboard} /> : null}
      {compareHref ? <CompareEntry compareHref={compareHref} /> : null}
    </section>
  );
}

function LeaderboardPreview({ data, shard, href, playerHref }: HomeLeaderboard) {
    const t = useTranslations();
  const platform = platformOfShard(shard);
  const top = data?.entries?.slice(0, TOP) ?? [];
  const seasonNo = data?.season_id?.match(/(\d+)$/)?.[1];
  return (
    <section className={styles.panel} aria-labelledby="v2-home-lb">
      <header className={styles.head}>
        <div>
          <h2 id="v2-home-lb" className={styles.title}>
            {t("랭킹 TOP")}{" "}{TOP}
          </h2>
          <p className={styles.sub}>
            {leaderboardRegionLabel(shard, t)}
          </p>
        </div>
        <Link href={href} className={styles.more}>
          {t("전체 랭킹 →")}</Link>
      </header>
      {data === undefined ? (
        <p className={styles.note} aria-busy="true">
          {t('랭킹을 불러오는 중…')}</p>
      ) : data === null ? (
        <p className={styles.note}>{t('랭킹을 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.')}</p>
      ) : top.length === 0 ? (
        <p className={styles.note}>{seasonNo ? t('시즌 {v0} 랭킹이 아직 없습니다.', { v0: seasonNo }) : t('이 지역에는 이번 시즌 랭킹이 없습니다.')}</p>
      ) : (
        <ol className={styles.board}>
          {top.map((e) => {

            const rank = leaderboardRank(e);
            return (
              <li key={e.account_id} data-rank={e.rank}>
                <span className={styles.pos}>{e.rank}</span>
                {rank.insignia ? <img src={rank.insignia.src} alt="" width={36} height={36} /> : <span className={styles.noInsignia} aria-hidden="true" />}
                <span className={styles.who}>
                  <Link href={playerHref(platform, e.player_name)}>{e.player_name}</Link>
                  <small>{rank.ranked ? t(rank.labelKo) : t("티어 정보 없음")}</small>
                </span>
                <span className={styles.stat}>
                  <strong className="v2-num">{e.average_kills == null ? "—" : e.average_kills.toFixed(2)}</strong>
                  <small>{t('평균 킬')}</small>
                </span>
                <span className={styles.rp}>
                  <strong className="v2-num">{fmt.int(e.rank_points)}</strong>
                  <small>RP</small>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function CompareEntry({ compareHref }: { compareHref: (targets: CompareTarget[]) => string }) {
    const t = useTranslations();
  const router = useRouter();
  const id = useId();
  const [rows, setRows] = useState<CompareTarget[]>([
    { platform: "steam", playerName: "" },
    { platform: "steam", playerName: "" },
  ]);
  const [error, setError] = useState<string | null>(null);

  // a favorite fills the first empty row (or opens a new one, up to 4)
  const pick = (target: CompareTarget) =>
    setRows((rs) => {
      const empty = rs.findIndex((r) => !r.playerName.trim());
      if (empty >= 0) return rs.map((r, j) => (j === empty ? target : r));
      return rs.length < 4 ? [...rs, target] : rs;
    });
  const unpick = (target: CompareTarget) =>
    setRows((rs) => rs.map((r) => (r.platform === target.platform && r.playerName.trim().toLowerCase() === target.playerName.toLowerCase() ? { ...r, playerName: "" } : r)));
  const filledNames = rows.filter((r) => r.playerName.trim());

  const update = (i: number, patch: Partial<CompareTarget>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function submit(e: FormEvent) {
    e.preventDefault();
    const filled = rows.map((r) => ({ ...r, playerName: r.playerName.trim() })).filter((r) => r.playerName);
    if (filled.length < 2) {
      setError(t("비교할 닉네임을 두 명 이상 입력하세요."));
      return;
    }
    setError(null);
    router.push(compareHref(filled));
  }

  return (
    <section className={styles.panel} aria-labelledby="v2-home-compare">
      <header className={styles.head}>
        <div>
          <h2 id="v2-home-compare" className={styles.title}>
            {t("플레이어 비교")}</h2>
        </div>
      </header>
      <FavoriteChips className={styles.favorites} onPick={pick} onUnpick={unpick} picked={filledNames} full={rows.length >= 4 && filledNames.length >= 4} />
      <form className={styles.compare} onSubmit={submit} aria-describedby={error ? `${id}-error` : undefined} noValidate>
        {rows.map((r, i) => (
          <div key={i} className={styles.row}>
            <span className={styles.slot} aria-hidden="true">
              {String.fromCharCode(65 + i)}
            </span>
            <span className="v2-sr-only" id={`${id}-p${i}-label`}>
              {t("플레이어 {v0} 플랫폼", { v0: i + 1 })}
            </span>
            <PlatformSelect
              id={`${id}-p${i}`}
              labelId={`${id}-p${i}-label`}
              value={r.platform}
              onChange={(platform) => update(i, { platform })}
              className={styles.platform}
            />
            <label className="v2-sr-only" htmlFor={`${id}-n${i}`}>
              {t("플레이어 {v0} 닉네임", { v0: i + 1 })}
            </label>
            <input
              id={`${id}-n${i}`}
              className={styles.input}
              value={r.playerName}
              onChange={(e) => update(i, { playerName: e.target.value })}
              placeholder={t("플레이어 {v0} 닉네임", { v0: i + 1 })}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        ))}
        <div className={styles.actions}>
          {rows.length < 4 ? (
            <button type="button" className={styles.add} onClick={() => setRows((rs) => [...rs, { platform: rs.at(-1)?.platform ?? "steam", playerName: "" }])}>
              {t("+ 플레이어 추가")}</button>
          ) : (
            <span />
          )}
          <button type="submit" className={styles.submit}>
            {t("비교하기")}</button>
        </div>
        {error ? (
          <p id={`${id}-error`} className={styles.error} role="alert">
            {t(error)}
          </p>
        ) : null}
      </form>
    </section>
  );
}
