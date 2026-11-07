"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useRef } from "react";

import { useSceneEntrance } from "@/motion/v2";
import { fmt, type FormModel, type FormPoint } from "@/v2/model/player";
import styles from "@/v2/scenes/player/form.module.css";

export interface FormRibbonProps {
  model: FormModel;
  matchHref: (matchId: string) => string;
  /** Selected mode card label ("랭크 스쿼드 1인칭"); null = all recent matches. */
  scopeLabel?: string | null;
  /** Recent matches before the mode filter. */
  total?: number;
  /** Matches whose mode is not known yet. */
  unknown?: number;
  /** Server per-mode list: stored history size and older matches still being collected. */
  history?: { stored: number; collecting: number } | null;
}

const BAND_LABEL: Record<FormPoint["band"], string> = {
  win: "치킨",
  top10: "TOP 10",
  mid: "중위권",
  low: "하위권",
  unknown: "수집 중",
};

/** Bar height encodes placement: 1st = full height, 100th = floor. */
function barHeight(placement: number | null): number {
  if (placement == null) return 10;
  const clamped = Math.min(Math.max(placement, 1), 100);
  return Math.round(100 - (Math.log(clamped) / Math.log(100)) * 82);
}

function describe(p: FormPoint, locale: string, t: ReturnType<typeof useTranslations>): string {
  const when = p.endedAt ? new Date(p.endedAt).toLocaleString(locale, { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : t("시간 미상");
  const base = p.placement == null ? t("{v0}, 순위 수집 중", { v0: when }) : t("{v0}, {v1}위", { v0: when, v1: p.placement });
  const extra = [p.mapKo ? t(p.mapKo) : null, p.modeKo ? t(p.modeKo) : null, p.kills != null ? t("{v0}킬", { v0: p.kills }) : null].filter(Boolean).join(", ");
  return extra ? `${base}, ${extra}` : base;
}

export function FormRibbon({ model, matchHref, scopeLabel = null, total, unknown = 0, history = null }: FormRibbonProps) {
    const t = useTranslations();
  const locale = useLocale();
  const scope = useRef<HTMLElement>(null);
  useSceneEntrance(scope);
  const count = model.points.length;

  return (
    <section ref={scope} className={styles.scene} aria-labelledby="v2-form-title">
      <header className={styles.head} data-v2-enter>
        <div>
          <h2 id="v2-form-title" className={styles.title}>
            {scopeLabel ? `${scopeLabel} ` : ""}{t("최근 {v0}경기", { v0: count })}</h2>
        </div>
        <dl className={styles.summary}>
          <div>
            <dt>{t('치킨')}</dt>
            <dd className={styles.win}>{model.known ? model.wins : "—"}</dd>
          </div>
          <div>
            <dt>{t('평균 순위')}</dt>
            <dd>{fmt.place(model.averagePlacement)}</dd>
          </div>
          <div>
            <dt>TOP 10</dt>
            <dd>
              {fmt.pct(model.top10Rate)}
              {model.top10Rate != null ? <small>%</small> : null}
            </dd>
          </div>
        </dl>
      </header>

      {count === 0 ? (
        <p className={styles.empty}>{t('최근 경기 중 이 모드로 플레이한 경기가 없습니다.')}</p>
      ) : null}
      <ol className={styles.ribbon} data-v2-enter aria-label={t('최근 경기 순위 (오래된 경기부터)')} hidden={count === 0}>
        {model.points.map((p) => (
          <li key={p.matchId} className={styles.slot}>
            <Link
              href={matchHref(p.matchId)}
              prefetch={false}
              className={styles.bar}
              data-v2-tour="bar"
              data-band={p.band}
              style={{ ["--h" as string]: `${barHeight(p.placement)}%` }}
              aria-label={describe(p, locale, t)}
            >
              <span className={styles.fill} aria-hidden="true" />
              <span className={styles.tip} aria-hidden="true">
                <strong>{p.placement == null ? "—" : `#${p.placement}`}</strong>
                {p.mapKo || p.modeKo ? (
                  <span className="v2-facts">
                    {p.mapKo ? <span>{t(p.mapKo)}</span> : null}
                    {p.modeKo ? <span>{t(p.modeKo)}</span> : null}
                  </span>
                ) : (
                  <span>{t(BAND_LABEL[p.band])}</span>
                )}
                {p.kills != null ? (
                  <span className="v2-facts">
                    <span>{t("{v0}킬", { v0: p.kills })}</span>
                    <span>{t('딜량')}{' '}{fmt.int(p.damage)}</span>
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <div className={styles.axis} aria-hidden="true">
        <span>{t('이전')}</span>
        <span className={styles.legend}>
          <i data-band="win" /> {t('치킨')}<i data-band="top10" /> TOP 10 <i data-band="mid" /> {t("그 외")}</span>
        <span>{t('최근')}</span>
      </div>
      {model.known < count ? (
        <p className={styles.note}>
          {t("{v0}경기는 아직 순위를 수집하는 중입니다.", { v0: count - model.known })}</p>
      ) : null}
    </section>
  );
}
