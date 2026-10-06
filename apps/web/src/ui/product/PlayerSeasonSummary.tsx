"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useState } from "react";

import type {
  LifetimeSummary,
  RankedSummary,
  SeasonSummary,
} from "@/api/product";
import { ObjectTransition } from "@/motion";
import styles from "@/ui/product/season-summary.module.css";

export interface PlayerSeasonSummaryProps {
  season?: SeasonSummary;
  ranked?: RankedSummary;
  lifetime?: LifetimeSummary;
  isLoading: boolean;
  seasonError?: string | null;
  rankedError?: string | null;
  lifetimeError?: string | null;
}

type SeasonMode = NonNullable<SeasonSummary["game_modes"]>[number];
type RankedMode = NonNullable<RankedSummary["game_modes"]>[number];
type LifetimeMode = NonNullable<LifetimeSummary["game_modes"]>[number];
type SummaryMode = SeasonMode | RankedMode | LifetimeMode;

const MODE_NAMES: Record<string, string> = {
  solo: "솔로 3인칭",
  "solo-fpp": "솔로 1인칭",
  duo: "듀오 3인칭",
  "duo-fpp": "듀오 1인칭",
  squad: "스쿼드 3인칭",
  "squad-fpp": "스쿼드 1인칭",
};

function formatNumber(value: number | null | undefined): string {
  if (value == null) return "—";
  return new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 }).format(value);
}

function modeName(value: string): string {
  return MODE_NAMES[value] ?? "기타 모드";
}

function ratioLabel(
  numerator: number | null | undefined,
  denominator: number | null | undefined
): string {
  if (numerator == null || denominator == null || denominator <= 0) return "—";
  return (numerator / denominator).toFixed(2);
}

function percentLabel(
  numerator: number | null | undefined,
  denominator: number | null | undefined
): string {
  if (numerator == null || denominator == null || denominator <= 0) return "—";
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function averageLabel(
  total: number | null | undefined,
  count: number | null | undefined
): string {
  if (total == null || count == null || count <= 0) return "—";
  return new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 }).format(
    total / count
  );
}

function activityCount(mode: SummaryMode): number {
  if ("matches_played" in mode && typeof mode.matches_played === "number") {
    return mode.matches_played;
  }
  return typeof mode.rounds_played === "number" ? mode.rounds_played : 0;
}

function rankPoint(mode: SummaryMode): number {
  if ("current_rank_point" in mode && typeof mode.current_rank_point === "number") {
    return mode.current_rank_point;
  }
  return 0;
}

function hasMeaningfulActivity(mode: SummaryMode): boolean {
  return activityCount(mode) > 0 || rankPoint(mode) > 0;
}

export function selectPrimaryMode<T extends SummaryMode>(
  modes: readonly T[]
): T | undefined {
  const meaningful = modes.filter(hasMeaningfulActivity);
  if (meaningful.length === 0) return undefined;

  return meaningful.reduce((best, candidate) => {
    const activityDelta = activityCount(candidate) - activityCount(best);
    if (activityDelta !== 0) return activityDelta > 0 ? candidate : best;

    const rankDelta = rankPoint(candidate) - rankPoint(best);
    if (rankDelta !== 0) return rankDelta > 0 ? candidate : best;

    return (candidate.kills ?? 0) > (best.kills ?? 0) ? candidate : best;
  });
}

function ErrorNotice({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="status" className={styles.error}>
      {message}
    </p>
  );
}

function ModeTabs<T extends SummaryMode>({
  modes,
  activeMode,
  label,
  onSelect,
}: {
  modes: readonly T[];
  activeMode?: T;
  label: string;
  onSelect: (gameMode: string) => void;
}) {
  if (modes.length <= 1) return null;

  return (
    <div role="tablist" aria-label={label} className={styles.modeTabs}>
      {modes.map((mode) => {
        const selected = mode.game_mode === activeMode?.game_mode;
        return (
          <button
            key={mode.game_mode}
            type="button"
            role="tab"
            aria-selected={selected}
            className={styles.modeTab}
            data-selected={selected ? "true" : "false"}
            onClick={() => onSelect(mode.game_mode)}
          >
            {modeName(mode.game_mode)}
          </button>
        );
      })}
    </div>
  );
}

function RankedPanel({
  summary,
  error,
}: {
  summary?: RankedSummary;
  error?: string | null;
}) {
    const t = useTranslations();
  const modes = (summary?.game_modes ?? []).filter(hasMeaningfulActivity);
  const primary = selectPrimaryMode(modes);
  const [selectedMode, setSelectedMode] = useState(primary?.game_mode ?? "");
  const active = modes.find((mode) => mode.game_mode === selectedMode) ?? primary;

  return (
    <article role="region" aria-label={t('랭크 요약')} className={styles.rankPanel}>
      <header className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>{t('현재 랭크')}</h3>
      </header>

      <ModeTabs
        modes={modes}
        activeMode={active}
        label={t('랭크 모드 선택')}
        onSelect={setSelectedMode}
      />

      {active ? (
        <div className={styles.modeTransitionClip}>
          <ObjectTransition objectKey={active.game_mode}>
            <div
              className={styles.primaryRank}
            data-p18-role="primary-competitive-mode"
          >
            <div className={styles.primaryModeHeading}>
              <span className={styles.modeLabel}>{modeName(active.game_mode)}</span>
              <div className={styles.rankIdentity}>
                <strong className={styles.tier}>
                  {active.rank_tier ?? active.rank ?? active.tier ?? "등급 정보 없음"}
                </strong>
                <span className={styles.rp}>
                  <strong>{formatNumber(active.current_rank_point)}</strong>
                  <span>RP</span>
                </span>
              </div>
            </div>

            <dl className={styles.metrics} aria-label={t('랭크 핵심 전적')}>
              <div className={styles.metric}>
                <dt className={styles.metricLabel}>{t('경기')}</dt>
                <dd className={styles.metricValue}>
                  {formatNumber(active.matches_played ?? active.rounds_played)}{t('경기')}</dd>
              </div>
              <div className={styles.metric}>
                <dt className={styles.metricLabel}>{t('승리')}</dt>
                <dd className={styles.metricValue}>{formatNumber(active.wins)}승</dd>
              </div>
              <div className={styles.metric}>
                <dt className={styles.metricLabel}>K/D</dt>
                <dd className={styles.metricValue}>
                  {ratioLabel(active.kills, active.deaths)}
                </dd>
              </div>
              <div className={styles.metric}>
                <dt className={styles.metricLabel}>{t('승률')}</dt>
                <dd className={styles.metricValue}>
                  {percentLabel(
                    active.wins,
                    active.matches_played ?? active.rounds_played
                  )}
                </dd>
              </div>
              <div className={styles.metric}>
                <dt className={styles.metricLabel}>Top 10</dt>
                <dd className={styles.metricValue}>
                  {percentLabel(
                    active.top10s,
                    active.matches_played ?? active.rounds_played
                  )}
                </dd>
              </div>
              <div className={styles.metric}>
                <dt className={styles.metricLabel}>{t('킬')}</dt>
                <dd className={styles.metricValue}>{formatNumber(active.kills)}{t('킬')}</dd>
              </div>
            </dl>
            </div>
          </ObjectTransition>
        </div>
      ) : (
        <div className={styles.rankEmptyCompact} data-p18-role="rank-empty-compact">
          <strong>{t('랭크 기록 없음')}</strong>
          <span>{t('현재 시즌에 플레이한 랭크 경기가 없습니다.')}</span>
        </div>
      )}

      <ErrorNotice message={error} />
    </article>
  );
}

function SeasonPanel({
  title,
  summary,
  error,
  lifetime = false,
}: {
  title: string;
  summary?: SeasonSummary | LifetimeSummary;
  error?: string | null;
  lifetime?: boolean;
}) {
    const t = useTranslations();
  const modes = (summary?.game_modes ?? []).filter(hasMeaningfulActivity);
  const primary = selectPrimaryMode(modes);
  const [selectedMode, setSelectedMode] = useState(primary?.game_mode ?? "");
  const active = modes.find((mode) => mode.game_mode === selectedMode) ?? primary;
  const tabLabel = lifetime ? "누적 모드 선택" : "현재 시즌 모드 선택";

  return (
    <article
      role="region"
      aria-label={lifetime ? "누적 요약" : "현재 시즌 요약"}
      className={lifetime ? styles.lifetimePanel : styles.seasonPanel}
    >
      <header className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>{title}</h3>
      </header>

      <ModeTabs
        modes={modes}
        activeMode={active}
        label={tabLabel}
        onSelect={setSelectedMode}
      />

      {active ? (
        <div className={styles.modeTransitionClip}>
          <ObjectTransition objectKey={active.game_mode}>
            <div
              className={styles.primarySeason}
            data-p18-role={lifetime ? "lifetime-primary-mode" : "primary-competitive-mode"}
          >
            <span className={styles.modeLabel}>{modeName(active.game_mode)}</span>
            <dl className={styles.seasonMetrics} aria-label={`${title} 핵심 전적`}>
              <div>
                <dt>{t('경기')}</dt>
                <dd>{formatNumber(active.rounds_played)}{t('경기')}</dd>
              </div>
              <div>
                <dt>{t('승리')}</dt>
                <dd>{formatNumber(active.wins)}승</dd>
              </div>
              <div>
                <dt>{t('킬')}</dt>
                <dd>{formatNumber(active.kills)}{t('킬')}</dd>
              </div>
              <div>
                <dt>{t('평균 대미지')}</dt>
                <dd>{averageLabel(active.damage_dealt, active.rounds_played)}</dd>
              </div>
              <div>
                <dt>Top 10</dt>
                <dd>{formatNumber(active.top10s)}회</dd>
              </div>
            </dl>
            </div>
          </ObjectTransition>
        </div>
      ) : (
        <div className={styles.emptyCompact}>
          <strong>{t('경기 기록 없음')}</strong>
          <span>{t('집계할 수 있는 경기가 없습니다.')}</span>
        </div>
      )}

      <ErrorNotice message={error} />
    </article>
  );
}

export function PlayerSeasonSummary({
  season,
  ranked,
  lifetime,
  isLoading,
  seasonError,
  rankedError,
  lifetimeError,
}: PlayerSeasonSummaryProps) {
    const t = useTranslations();
  if (isLoading && !season && !ranked && !lifetime) {
    return (
      <section aria-labelledby="season-summary-title" className={styles.loadingShell}>
        <h2 id="season-summary-title">{t('전적 요약')}</h2>
        <p role="status" className={styles.loading}>
          전적을 불러오는 중입니다.
        </p>
        <div className={styles.loadingBar} aria-hidden="true" />
      </section>
    );
  }

  return (
    <section id="overview" aria-labelledby="season-summary-title" className={styles.section}>
      <header className={styles.header}>
        <h2 id="season-summary-title">{t('전적 요약')}</h2>
      </header>

      <div className={styles.primaryGrid}>
        <RankedPanel summary={ranked} error={rankedError} />
        <SeasonPanel title={t('현재 시즌')} summary={season} error={seasonError} />
      </div>

      <SeasonPanel
        title={t('누적')}
        summary={lifetime}
        error={lifetimeError}
        lifetime
      />
    </section>
  );
}
