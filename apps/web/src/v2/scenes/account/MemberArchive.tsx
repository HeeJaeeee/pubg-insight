"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { archiveQueryOptions, rankHistoryQueryOptions, type ArchivedPlayer, type RankHistoryPoint } from "@/api/account";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { resolveGameMode, resolveRank } from "@/v2/assets/registry";
import { playerPath } from "@/v2/data/paths";
import styles from "@/v2/scenes/account/account.module.css";

const when = (iso: string | null | undefined, locale: string) =>
  iso ? new Date(iso).toLocaleDateString(locale, { month: "long", day: "numeric" }) : "—";

const KIND_LABEL = { default: "기본 플레이어", favorite: "즐겨찾기" } as const;

/** Players whose new matches are stored automatically (default player + newest favourites). */
export function ArchiveBlock({ enabled }: { enabled: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const archive = useQuery(archiveQueryOptions({ enabled }));
  const items = archive.data?.items ?? [];
  return (
    <section id="archive" className={styles.block} aria-labelledby="archive-title">
      <header className={styles.blockHead}>
        <h2 id="archive-title" className={styles.blockTitle}>
          {t("경기 자동 보관")}
        </h2>
      </header>
      <p className={styles.muted}>
        {t("PUBG는 14일이 지난 경기를 지웁니다. 기본 플레이어와 즐겨찾기(최근 {v0}명)의 새 경기는 6시간마다 자동으로 저장되어, 지난 뒤에도 다시 볼 수 있습니다.", { v0: archive.data?.favorites_cap ?? 10 })}
      </p>
      {items.length > 0 ? (
        <ul className={styles.list}>
          {items.map((p: ArchivedPlayer) => (
            <li key={`${p.platform}:${p.account_id}`} className={styles.item}>
              <Link href={playerPath(p.platform, p.player_name)}>{p.player_name}</Link>
              <small>{t(KIND_LABEL[p.kind])}</small>
              <small className="v2-num">
                {t("보관 {v0}경기", { v0: p.archived_matches })}
                <span className={styles.itemGap}>{t("마지막 확인 {v0}", { v0: when(p.last_checked_at, locale) })}</span>
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{archive.isLoading ? t("불러오는 중…") : t("기본 플레이어를 등록하거나 플레이어를 즐겨찾기하면 자동 보관이 시작됩니다.")}</p>
      )}
    </section>
  );
}

const W = 640;
const H = 220;
const PAD = { l: 52, r: 16, t: 14, b: 28 };

/** Line of rank points over the days the archive recorded (one mode). */
export function RankChart({ points, locale }: { points: readonly RankHistoryPoint[]; locale: string }) {
  const t = useTranslations();
  const values = points.map((p) => p.rank_point).filter((v): v is number => v != null);
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 50); // a flat line still gets a readable scale
  const lo = min - span * 0.15;
  const hi = max + span * 0.15;
  const day = (p: RankHistoryPoint) => new Date(`${p.date}T00:00:00Z`).getTime();
  const t0 = day(points[0]!);
  const t1 = day(points[points.length - 1]!);
  const x = (p: RankHistoryPoint) => PAD.l + (t1 === t0 ? (W - PAD.l - PAD.r) / 2 : ((day(p) - t0) / (t1 - t0)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const drawn = points.filter((p) => p.rank_point != null);
  const path = drawn.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.rank_point!).toFixed(1)}`).join(" ");
  const last = drawn[drawn.length - 1]!;
  const first = drawn[0]!;
  const label = (p: RankHistoryPoint) => new Date(`${p.date}T00:00:00Z`).toLocaleDateString(locale, { month: "numeric", day: "numeric", timeZone: "UTC" });
  const delta = Math.round(last.rank_point! - first.rank_point!);
  return (
    <figure className={styles.rankFigure}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("랭크 포인트 변화: {v0}에서 {v1}", { v0: Math.round(first.rank_point!), v1: Math.round(last.rank_point!) })}>
        {[...new Set([min, max])].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className={styles.rankGrid} />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className={styles.rankAxis}>
              {Math.round(v)}
            </text>
          </g>
        ))}
        {drawn.length > 1 ? <path d={path} className={styles.rankLine} /> : null}
        {drawn.map((p) => (
          <circle key={p.date} cx={x(p)} cy={y(p.rank_point!)} r={p === last ? 4.5 : 2.5} className={p === last ? styles.rankDotLast : styles.rankDot}>
            <title>{`${label(p)} ${Math.round(p.rank_point!)} RP`}</title>
          </circle>
        ))}
        <text x={PAD.l} y={H - 8} className={styles.rankAxis}>
          {label(first)}
        </text>
        <text x={W - PAD.r} y={H - 8} textAnchor="end" className={styles.rankAxis}>
          {label(last)}
        </text>
      </svg>
      <figcaption className={`v2-num ${styles.rankCaption}`}>
        <strong>{Math.round(last.rank_point!)} RP</strong>
        {last.tier ? <span>{resolveRank(last.sub_tier ? `${last.tier}-${last.sub_tier}` : last.tier).labelKo}</span> : null}
        {drawn.length > 1 ? <span>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}</span> : null}
      </figcaption>
    </figure>
  );
}

/** Rank-point history of a tracked player, one chart per ranked mode. */
export function RankHistoryBlock({ enabled }: { enabled: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const archive = useQuery(archiveQueryOptions({ enabled }));
  const players = archive.data?.items ?? [];
  const [pick, setPick] = useState(0);
  const player = players[Math.min(pick, Math.max(0, players.length - 1))];
  const history = useQuery(rankHistoryQueryOptions(player?.platform ?? "", player?.account_id ?? "", { enabled: enabled && Boolean(player) }));
  const byMode = useMemo(() => {
    const map = new Map<string, RankHistoryPoint[]>();
    for (const p of history.data?.points ?? []) map.set(p.game_mode, [...(map.get(p.game_mode) ?? []), p]);
    return [...map.entries()];
  }, [history.data]);
  const [mode, setMode] = useState<string | null>(null);
  const current = byMode.find(([m]) => m === mode) ?? byMode[0];
  return (
    <section id="rank" className={styles.block} aria-labelledby="rank-title">
      <header className={styles.blockHead}>
        <h2 id="rank-title" className={styles.blockTitle}>
          {t("랭크 변화")}
        </h2>
      </header>
      <p className={styles.muted}>{t("PUBG는 지난 랭크 기록을 제공하지 않습니다. 이 사이트가 하루에 한 번 기록한 랭크 포인트를 이어 그립니다.")}</p>
      {players.length > 1 ? (
        <ul className={styles.chips} aria-label={t("플레이어 선택")}>
          {players.map((p, i) => (
            <li key={`${p.platform}:${p.account_id}`}>
              <button type="button" className={styles.rankPick} aria-pressed={i === pick} onClick={() => { setPick(i); setMode(null); }}>
                {p.player_name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {!player ? (
        <p className={styles.muted}>{archive.isLoading ? t("불러오는 중…") : t("기본 플레이어를 등록하거나 플레이어를 즐겨찾기하면 기록이 시작됩니다.")}</p>
      ) : history.isLoading ? (
        <p className={styles.muted}>{t("불러오는 중…")}</p>
      ) : !current ? (
        <p className={styles.muted}>{t("아직 기록이 없습니다. 하루에 한 번 기록되므로 내일부터 그래프가 그려집니다.")}</p>
      ) : (
        <>
          {byMode.length > 1 ? (
            <ul className={styles.chips} aria-label={t("게임 모드")}>
              {byMode.map(([m]) => (
                <li key={m}>
                  <button type="button" className={styles.rankPick} aria-pressed={m === current[0]} onClick={() => setMode(m)}>
                    {t(resolveGameMode(m).labelKo)}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>{t(resolveGameMode(current[0]).labelKo)}</p>
          )}
          <RankChart points={current[1]} locale={locale} />
        </>
      )}
    </section>
  );
}
