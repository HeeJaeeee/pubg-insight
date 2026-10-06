import { useTranslations } from "@/i18n/useTranslations";
import type { AnalysisProvenance } from "@/api/product";
import styles from "@/ui/statistics/statistics.module.css";

export interface AnalysisContextStripProps {
  provenance: AnalysisProvenance;
}

function dateOnly(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "—";
}

function updatedLabel(value: string): string {
  return value.slice(0, 16).replace("T", " ");
}

export function AnalysisContextStrip({ provenance }: AnalysisContextStripProps) {
    const t = useTranslations();
  const excluded = Math.max(
    provenance.partial_match_count,
    provenance.sample_size - provenance.valid_match_count
  );

  return (
    <details className={styles.contextDisclosure}>
      <summary>{t('분석 기준')}</summary>
      <div className={styles.context} role="region" aria-label={t('분석 기준 상세')}>
        <div className={styles.contextItem}>
          <span className={styles.contextLabel}>{t('분석 경기')}</span>
          <strong className={styles.contextValue}>
            {provenance.valid_match_count}{t('경기')}</strong>
        </div>
        {excluded > 0 ? (
          <div className={styles.contextItem}>
            <span className={styles.contextLabel}>{t('제외된 경기')}</span>
            <strong className={styles.contextValue}>{excluded}{t('경기')}</strong>
          </div>
        ) : null}
        <div className={styles.contextItem}>
          <span className={styles.contextLabel}>{t('분석 구간')}</span>
          <strong className={styles.contextValue}>
            {dateOnly(provenance.window_start)} — {dateOnly(provenance.window_end)}
          </strong>
        </div>
        <div className={styles.contextItem}>
          <span className={styles.contextLabel}>{t('업데이트')}</span>
          <strong className={styles.contextValue}>
            {updatedLabel(provenance.updated_at)}
          </strong>
        </div>
      </div>
    </details>
  );
}
