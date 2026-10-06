import { useTranslations } from "@/i18n/useTranslations";
import type { ReactNode } from "react";

import styles from "@/ui/compositions/compositions.module.css";

export interface WeaponFocusFrameProps {
  weaponName: string;
  usageRateLabel: string;
  killsLabel: string;
  damageLabel: string;
  placementLabel?: string;
  attachmentName?: string;
  visual?: ReactNode;
}

export function WeaponFocusFrame({
  weaponName,
  usageRateLabel,
  killsLabel,
  damageLabel,
  placementLabel,
  attachmentName,
  visual,
}: WeaponFocusFrameProps) {
    const t = useTranslations();
  return (
    <section
      data-object="weapon"
      aria-label={`무기 ${weaponName}`}
      className={styles.weaponFrame}
    >
      <div className={styles.weaponSubject}>
        <div>
          <span className={`${styles.eyebrow} t-label`}>WEAPON</span>
          <h2 className={`${styles.weaponName} t-title`}>{weaponName}</h2>
        </div>
        {visual ? <div className={styles.weaponVisual}>{visual}</div> : null}
      </div>

      <dl className={styles.primaryMetrics} aria-label={`${weaponName} 주요 지표`}>
        <div className={styles.metric}>
          <dt className="t-label">{t('사용률')}</dt>
          <dd className={`${styles.metricValue} t-numeric`}>{usageRateLabel}</dd>
        </div>
        <div className={styles.metric}>
          <dt className="t-label">{t('킬')}</dt>
          <dd className={`${styles.metricValue} t-numeric`}>{killsLabel}</dd>
        </div>
        <div className={styles.metric}>
          <dt className="t-label">{t('대미지')}</dt>
          <dd className={`${styles.metricValue} t-numeric`}>{damageLabel}</dd>
        </div>
        {placementLabel ? (
          <div className={styles.metric}>
            <dt className="t-label">{t('배치')}</dt>
            <dd className={`${styles.metricValue} t-numeric`}>{placementLabel}</dd>
          </div>
        ) : null}
      </dl>

      {attachmentName ? (
        <div data-object="attachment" className={styles.attachmentLine}>
          <span className="t-label">{t('파츠')}</span>
          <strong>{attachmentName}</strong>
        </div>
      ) : null}
    </section>
  );
}

WeaponFocusFrame.displayName = "WeaponFocusFrame";
