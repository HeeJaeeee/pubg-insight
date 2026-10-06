"use client";
import { useTranslations } from "@/i18n/useTranslations";
/**
 * PUBG Insight WeaponVisualStage.
 *
 * The official weapon render is the dominant non-text visual object. The
 * weapon image keeps its natural ~3.5:1 rifle silhouette (object-fit: contain,
 * never cropped/stretched). Primary metrics read as attributes of the weapon
 * object, not as free-floating KPI cards. Attachment rail and provenance hang
 * off the same object relationship.
 */

import type { ReactNode } from "react";

import styles from "@/ui/compositions/compositions.module.css";
import { MetricValueTransition, WeaponRenderTransition } from "@/motion";
import { richWeaponAssetById, weaponAssetById } from "@/ui/compositions/weaponRegistry";

export interface WeaponVisualStageProps {
  weaponId: string;
  weaponName: string;
  weaponClass: string;
  usageRateLabel: string;
  killsLabel: string;
  damageLabel: string;
  placementLabel?: string;
  matchCountLabel?: string;
  top10RateLabel?: string;
  /** Prefer the richer locally materialized official render in product surfaces. */
  preferRichVisual?: boolean;
  /** Optional custom visual (tests/stories may inject). Defaults to the pinned canonical render. */
  visual?: ReactNode;
  children?: ReactNode;
}

export function WeaponVisualStage({
  weaponId,
  weaponName,
  weaponClass,
  usageRateLabel,
  killsLabel,
  damageLabel,
  placementLabel,
  matchCountLabel,
  top10RateLabel,
  preferRichVisual = false,
  visual,
  children,
}: WeaponVisualStageProps) {
    const t = useTranslations();
  const legacySrc = weaponAssetById(weaponId);
  const richSrc = richWeaponAssetById(weaponId);
  const src = preferRichVisual ? (richSrc ?? legacySrc) : (legacySrc ?? richSrc);

  return (
    <section
      data-object="weapon"
      data-weapon-id={weaponId}
      aria-label={`무기 ${weaponName}`}
      className={styles.weaponFrame}
    >
      <div className={styles.stageGrid}>
        <div data-object="weapon-visual" className={styles.visualStage}>
          <div className={styles.weaponRenderClip}>
            <WeaponRenderTransition
              transitionKey={weaponId}
              continuitySourceKey={`weapon:${weaponId}`}
            >
              {visual ? (
                visual
              ) : (
                <img
                  className={styles.weaponRender}
                  src={src}
                  alt={`${weaponName} 공식 렌더`}
                  data-weapon-class={weaponClass}
                  loading="lazy"
                  decoding="async"
                />
              )}
            </WeaponRenderTransition>
          </div>
        </div>

        <dl className={styles.primaryMetrics} aria-label={`${weaponName} 주요 지표`}>
          {matchCountLabel ? (
            <div className={styles.metric}>
              <dt className="t-label">{t('사용 경기')}</dt>
              <dd className={`${styles.metricValue} ${styles.metricValueClip} t-numeric`}>
                <MetricValueTransition transitionKey={`${weaponId}:matchCount`}>
                  {matchCountLabel}
                </MetricValueTransition>
              </dd>
            </div>
          ) : null}
          <div className={styles.metric}>
            <dt className="t-label">{t('사용률')}</dt>
            <dd className={`${styles.metricValue} ${styles.metricValueClip} t-numeric`}>
              <MetricValueTransition transitionKey={`${weaponId}:usage`}>
                {usageRateLabel}
              </MetricValueTransition>
            </dd>
          </div>
          <div className={styles.metric}>
            <dt className="t-label">{t('킬')}</dt>
            <dd className={`${styles.metricValue} ${styles.metricValueClip} t-numeric`}>
              <MetricValueTransition transitionKey={`${weaponId}:kills`}>
                {killsLabel}
              </MetricValueTransition>
            </dd>
          </div>
          <div className={styles.metric}>
            <dt className="t-label">{t('대미지')}</dt>
            <dd className={`${styles.metricValue} ${styles.metricValueClip} t-numeric`}>
              <MetricValueTransition transitionKey={`${weaponId}:damage`}>
                {damageLabel}
              </MetricValueTransition>
            </dd>
          </div>
          {placementLabel ? (
            <div className={styles.metric}>
              <dt className="t-label">{t('배치')}</dt>
              <dd className={`${styles.metricValue} ${styles.metricValueClip} t-numeric`}>
                <MetricValueTransition transitionKey={`${weaponId}:placement`}>
                  {placementLabel}
                </MetricValueTransition>
              </dd>
            </div>
          ) : null}
          {top10RateLabel ? (
            <div className={styles.metric}>
              <dt className="t-label">Top 10</dt>
              <dd className={`${styles.metricValue} ${styles.metricValueClip} t-numeric`}>
                <MetricValueTransition transitionKey={`${weaponId}:top10`}>
                  {top10RateLabel}
                </MetricValueTransition>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {children}
    </section>
  );
}

WeaponVisualStage.displayName = "WeaponVisualStage";
