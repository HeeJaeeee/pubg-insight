import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { formatRemaining, type GateStep } from "@/v2/data/loadGate";
import { Button } from "@/v2/foundation/primitives";
import { resolveMap } from "@/v2/assets/registry";
import { PlatformBadge } from "@/v2/shell/PlatformBadge";
import styles from "@/v2/scenes/player/loading.module.css";

export type LoadingStep = Pick<GateStep, "label" | "done"> & Partial<Pick<GateStep, "key" | "failed">>;

export interface LoadingAnalysis {
  ready: number;
  total: number;
  /** Seconds left (server estimate, counted down); 0 = finishing up; null = not estimated yet. */
  etaSeconds: number | null;
}

export interface PlayerLoadingProps {
  playerName: string;
  /** Platform value (steam, kakao, xbox, psn); shown as its mark. */
  platform: string;
  steps: readonly LoadingStep[];
  /** Match analysis still running. */
  analysis?: LoadingAnalysis | null;
  /** Sections that failed to load (after automatic retries). */
  failed?: readonly string[];
  onRetry?: () => void;
  /** Open the page with what has loaded so far (explicit user choice). */
  onShowAvailable?: () => void;
  /** The first answers are taking unusually long (busy service): say so instead of looking stuck. */
  slow?: boolean;
  /** Analysis made no progress for a while: stop counting and offer to open what is ready. */
  stalled?: boolean;
  onKeepWaiting?: () => void;
}

/**
 * Full-screen "전적 불러오는 중" state: shown until every opening section has its final answer
 * and the recent matches are analysed, so the page never renders half-counted statistics. While
 * matches are analysed a countdown panel shows the time left, so the screen never looks frozen.
 */
export function PlayerLoading({
  playerName,
  platform,
  steps,
  analysis,
  failed = [],
  onRetry,
  onShowAvailable,
  slow = false,
  stalled = false,
  onKeepWaiting,
}: PlayerLoadingProps) {
    const t = useTranslations();
  const locale = useLocale();
  const done = steps.filter((s) => s.done && !s.failed).length;
  const pct = Math.round((done / Math.max(1, steps.length)) * 100);
  const hasFailure = failed.length > 0;
  const art = resolveMap("Baltic_Main").theme ?? resolveMap("Baltic_Main").selection;
  const showStalled = stalled && !hasFailure;
  // any analysis object from the gate means "show the time" (it arrives at the latest 5 s in)
  const showEta = Boolean(analysis && !hasFailure && !showStalled);
  return (
    <section className={styles.screen} data-v2-dark="" aria-labelledby="v2-loading-title" aria-busy={!hasFailure}>
      {art ? <img className={styles.art} src={art.src} alt="" aria-hidden="true" decoding="async" /> : null}
      <div className={styles.layout}>
        <div className={styles.copy}>
          <PlatformBadge platform={platform} />
          <h1 id="v2-loading-title" className={styles.title}>
            {playerName}
          </h1>
          {hasFailure ? (
            <p className={styles.lead} role="alert">
              {t("일부 기록을 불러오지 못했습니다:")}{" "}{failed.map((label) => t(label)).join(", ")}
            </p>
          ) : (
            <p className={styles.lead} role="status" aria-live="polite">
              {t("전적 불러오는 중…")}{" "}{done}/{steps.length}
            </p>
          )}
          <div className={styles.bar} role="progressbar" aria-label={t('전적 불러오기 진행률')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <ul className={styles.steps}>
            {steps.map((s) => (
              <li key={s.key ?? s.label} data-done={(s.done && !s.failed) || undefined} data-failed={s.failed || undefined}>
                <span className={styles.dot} aria-hidden="true" />
                {t(s.label)}
                <span className="v2-sr-only">{s.failed ? t(" 실패") : s.done ? t(" 완료") : t(" 불러오는 중")}</span>
              </li>
            ))}
          </ul>
          {slow && !hasFailure ? (
            <p className={styles.slow} role="status">
              {t("접속자가 많아 평소보다 오래 걸리고 있습니다.")}</p>
          ) : null}
          {showEta && (analysis!.etaSeconds ?? 0) >= 60 ? (
            <p className={styles.slow} role="status">
              {t("현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다")}</p>
          ) : null}
          <div className={styles.reveal} data-shown={(showEta && analysis!.total > 0) || undefined} aria-hidden={!(showEta && analysis!.total > 0)}>
            <div>
              <p className={styles.count}>
                {t("경기 분석")}{" "}{analysis?.ready ?? 0}/{analysis?.total ?? 0}
              </p>
            </div>
          </div>
          {hasFailure ? (
            <div className={styles.actions}>
              {onRetry ? (
                <Button variant="primary" onClick={onRetry}>
                  {t("다시 시도")}</Button>
              ) : null}
              {onShowAvailable ? (
                <Button variant="quiet" onClick={onShowAvailable}>
                  {t("불러온 기록만 보기")}</Button>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className={`${styles.reveal} ${styles.etaSlot}`} data-shown={showStalled || showEta || undefined} aria-hidden={!(showStalled || showEta)}>
          <div className={styles.etaClip}>
            {showStalled ? (
              <aside className={styles.eta} data-stalled="" role="alert" aria-atomic="true">
                <p>
                  {t("분석이")}<br />
                  <strong className={styles.etaTime}>{t('평소보다 오래 걸리고 있습니다')}</strong>
                </p>
                <p className={styles.stalledBody}>
                  {analysis && analysis.total > 0 ? t("{v0}경기 중 {v1}경기를 분석했습니다. ", { v0: analysis.total, v1: analysis.ready }) : ""}
                  {t("분석된 전적을 먼저 볼 수 있고, 남은 경기는 페이지에서 이어서 반영됩니다.")}</p>
                <div className={styles.actions}>
                  {onShowAvailable ? (
                    <Button variant="primary" onClick={onShowAvailable}>
                      {t("분석된 전적 먼저 보기")}</Button>
                  ) : null}
                  {onKeepWaiting ? (
                    <Button variant="quiet" onClick={onKeepWaiting}>
                      {t("계속 기다리기")}</Button>
                  ) : null}
                </div>
              </aside>
            ) : null}
            {showEta ? (
              <aside className={styles.eta} aria-live="polite" aria-atomic="true">
                {analysis!.etaSeconds == null ? (
                  <p>
                    {t("분석 완료까지 남은 시간을")}<br />
                    <strong className={styles.etaTime}>{t('계산하는 중')}</strong>
                  </p>
                ) : analysis!.etaSeconds === 0 ? (
                  <p>
                    {t("분석을")}<br />
                    <strong className={styles.etaTime}>{t('마무리하는 중')}</strong>{locale === "ko" ? t("입니다") : null}</p>
                ) : (
                  <p>
                    {t("분석 완료까지")}<br />
                    <strong className={styles.etaTime}>{formatRemaining(analysis!.etaSeconds, locale)}</strong> {t("남았습니다")}</p>
                )}
              </aside>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
