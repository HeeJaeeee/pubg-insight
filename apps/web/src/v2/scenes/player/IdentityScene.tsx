"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useMemo, useRef, useState, type ReactNode } from "react";

import { useNumberRoll, useSceneEntrance } from "@/motion/v2";
import type { SyncTone } from "@/v2/data/syncStatus";
import { Label, Stage } from "@/v2/foundation/primitives";
import { resolveRank } from "@/v2/assets/registry";
import type { IdentityModel, ModeCard } from "@/v2/model/player";
import styles from "@/v2/scenes/player/identity.module.css";
import { PlatformBadge } from "@/v2/shell/PlatformBadge";
import { useLocale } from "next-intl";

export interface IdentitySceneProps {
  playerName: string;
  /** Platform value (steam, kakao, xbox, psn); shown as its mark. */
  platform: string;
  model: IdentityModel;
  /** Collection status line; omitted (e.g. lab fixtures) shows nothing. */
  sync?: SyncTone | null;
  analysisProgress?: { ready: number; total: number } | null;
  actions?: ReactNode;
  /** Controlled mode card (drives the recent-form graph); omit for local state. */
  selectedKey?: string | null;
  onSelectMode?: (key: string) => void;
  /** Ranked lookup failed (not "no ranked record"): the rank line says so and the rest of the page stays. */
  rankFailed?: boolean;
}

function RollingNumber({ value, decimals = 0, suffix }: { value: number | null; decimals?: number; suffix?: string }) {
    const locale = useLocale();
  const ref = useRef<HTMLSpanElement>(null);
  useNumberRoll(ref, value, { decimals });
  const initial =
    value == null ? "—" : value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <>
      <span ref={ref} className="v2-num">
        {initial}
      </span>
      {suffix && value != null ? <span className={styles.unit}>{suffix}</span> : null}
    </>
  );
}

function heroFor(card: ModeCard): { label: string; value: number | null; decimals: number; suffix?: string } {
  // When the insignia is missing the RP already occupies the insignia stage, so K/D leads instead.
  if (card.source === "ranked" && card.rankPoint != null && card.rank.insignia) return { label: "RANK POINT", value: card.rankPoint, decimals: 0, suffix: "RP" };
  return { label: "K/D", value: card.kd, decimals: 2 };
}

type SupportStat = { label: string; value: number; decimals: number; suffix?: string };

/** First three available supporting values; missing upstream fields are skipped rather than shown as dashes. */
function supportFor(card: ModeCard, heroLabel: string): SupportStat[] {
  const pct = (v: number | null) => (v == null ? null : v * 100);
  const candidates: Array<Omit<SupportStat, "value"> & { value: number | null }> = [
    { label: "K/D", value: heroLabel === "K/D" ? null : card.kd, decimals: 2 },
    { label: "승률", value: pct(card.winRate), decimals: 1, suffix: "%" },
    { label: "TOP 10", value: pct(card.top10Rate), decimals: 0, suffix: "%" },
    { label: "평균 딜량", value: card.avgDamage, decimals: 0 },
    { label: "킬", value: card.kills, decimals: 0 },
  ];
  return candidates.filter((c): c is SupportStat => c.value != null).slice(0, 3);
}

/** Text-only collection status (yellow: still arriving, green: complete, red: could not finish). */
function SyncLine({ tone, progress }: { tone: SyncTone; progress?: { ready: number; total: number } | null }) {
    const t = useTranslations();
  return (
    <div className={styles.sync} data-tone={tone} role="status" aria-live="polite">
      {tone === "loading" && progress ? (
        <>
          <p className={styles.syncHead}>
            {t("경기 분석")}{" "}{progress.ready}/{progress.total}<span className={styles.syncSpinner} aria-hidden="true" />
          </p>
          <p>{t("먼저 분석된 경기로 보여 주는 중이며, 끝나는 대로 갱신됩니다.")}</p>
        </>
      ) : tone === "loading" ? (
        <>
          <p className={styles.syncHead}>
            {t("분석 완료.")}<span className={styles.syncSpinner} aria-hidden="true" />
          </p>
          <p>{t('과거 게임 전적은 계속 불러오는 중이며, 실시간으로 업데이트됩니다.')}</p>
        </>
      ) : tone === "done" ? (
        <p className={styles.syncHead}>{t('전적 수집 완료')}</p>
      ) : (
        <>
          <p className={styles.syncHead}>{t('일부 전적을 불러오지 못했습니다.')}</p>
          <p>{t('잠시 뒤 새로고침하면 다시 불러옵니다.')}</p>
        </>
      )}
    </div>
  );
}

export function IdentityScene({ playerName, platform, model, sync, analysisProgress, actions, selectedKey: controlledKey, onSelectMode, rankFailed }: IdentitySceneProps) {
    const locale = useLocale();
    const t = useTranslations();
  const scope = useRef<HTMLElement>(null);
  const [localKey, setLocalKey] = useState(model.primaryKey);
  const selectedKey = controlledKey !== undefined ? controlledKey : localKey;
  const setSelectedKey = (key: string) => (onSelectMode ? onSelectMode(key) : setLocalKey(key));
  useSceneEntrance(scope);

  const active = useMemo(
    () => model.modes.find((m) => m.key === selectedKey) ?? model.modes.find((m) => m.active) ?? null,
    [model.modes, selectedKey],
  );
  const hero = active ? heroFor(active) : null;
  // a failed rank lookup shows no insignia: Unranked art would be a guess
  const rank = rankFailed ? undefined : (active?.rank ?? resolveRank(null));
  const nameSize = playerName.length > 16 ? "long" : playerName.length > 11 ? "mid" : "short";

  return (
    <section ref={scope} className={styles.scene} aria-labelledby="v2-identity-name">
      <Stage dark className={styles.insigniaStage} floor={false}>
        <div className={styles.insigniaWrap} data-v2-enter>
          {rank?.insignia ? (
            <img
              key={rank.insignia.src}
              className={styles.insignia}
              src={rank.insignia.src}
              alt={rank.ranked ? t("{v0} 휘장", { v0: t(rank.labelKo) }) : t("랭크 없음")}
              width={512}
              height={512}
              data-ranked={rank.ranked}
            />
          ) : (
            <span className={styles.insigniaText}>
              {active?.rankPoint != null ? (
                <>
                  <span className="v2-num">{Math.round(active.rankPoint).toLocaleString(locale)}</span>
                  <small>RP</small>
                </>
              ) : (
                (rank?.tier ?? "—")
              )}
            </span>
          )}
        </div>
      </Stage>

      <div className={styles.identity}>
        <div className={styles.meta} data-v2-enter>
          <PlatformBadge platform={platform} />
          <div className={`v2-reveal ${styles.syncSlot}`} data-shown={sync ? "" : undefined} aria-hidden={!sync}>
            <div>{sync ? <SyncLine tone={sync} progress={analysisProgress} /> : null}</div>
          </div>
        </div>
        <h1 id="v2-identity-name" className={styles.name} data-size={nameSize} data-v2-enter>
          {playerName}
        </h1>
        <p className={styles.rankLine} data-v2-enter>
          {rank?.ranked ? (
            <>
              <span className={styles.rankTier}>{t(rank.label)}</span>
              {active?.bestRankPoint != null ? (
                <span className={styles.rankBest}>{t("최고")}{" "}{Math.round(active.bestRankPoint).toLocaleString(locale)} RP</span>
              ) : null}
            </>
          ) : (
            <span className={styles.rankNone}>{rankFailed ? t('랭크 정보를 불러오지 못했습니다') : t('이번 시즌 랭크 기록 없음')}</span>
          )}
        </p>
        {actions ? (
          <div className={styles.actions} data-v2-enter>
            {actions}
          </div>
        ) : null}
      </div>

      {active && hero ? (
        <dl className={styles.stats} data-v2-enter aria-live="polite">
          <div className={styles.hero}>
            <dt>{t(hero.label)}</dt>
            <dd>
              <RollingNumber value={hero.value} decimals={hero.decimals} suffix={hero.suffix} />
            </dd>
          </div>
          <div className={styles.support}>
            {supportFor(active, hero.label).map((s) => (
              <div key={s.label}>
                <dt>{t(s.label)}</dt>
                <dd>
                  <RollingNumber value={s.value} decimals={s.decimals} suffix={s.suffix} />
                </dd>
              </div>
            ))}
          </div>
        </dl>
      ) : (
        <p className={styles.empty} data-v2-enter>
          {t("이번 시즌 플레이 기록이 아직 없습니다.")}</p>
      )}

      <nav className={styles.modes} aria-label={t('게임 모드')} data-v2-enter>
        {model.modes.map((m) => (
          <button
            key={m.key}
            type="button"
            className={styles.mode}
            aria-pressed={active?.key === m.key}
            data-active={m.active}
            disabled={!m.active}
            onClick={() => setSelectedKey(m.key)}
          >
            <span className={styles.modeSource}>{m.source === "ranked" ? t('랭크') : t("일반")}</span>
            <span className={styles.modeName}>{t(m.mode.labelKo)}</span>
            <span className={styles.modeRounds}>{m.active ? t("{v0}경기", { v0: m.rounds }) : t("기록 없음")}</span>
          </button>
        ))}
      </nav>
    </section>
  );
}
