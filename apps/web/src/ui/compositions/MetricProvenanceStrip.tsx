import { useTranslations } from "@/i18n/useTranslations";
import styles from "@/ui/compositions/compositions.module.css";

export interface MetricProvenanceStripProps {
  sampleSize: number;
  validMatchCount: number;
  partialMatchCount: number;
  windowLabel: string;
  updatedLabel: string;
  parserVersion: string;
  metricDefinitionVersion: string;
}

export function MetricProvenanceStrip({
  sampleSize,
  validMatchCount,
  partialMatchCount,
  windowLabel,
  updatedLabel,
}: MetricProvenanceStripProps) {
    const t = useTranslations();
  const excludedCount = Math.max(0, sampleSize - validMatchCount);

  return (
    <details
      data-object="provenance"
      className={styles.provenanceDisclosure}
    >
      <summary>{t('분석 기준')}</summary>
      <div className={styles.provenance}>
        <span>{windowLabel}</span>
        <span>
          <strong className="t-numeric">{validMatchCount}</strong>경기 분석
        </span>
        {excludedCount > 0 || partialMatchCount > 0 ? (
          <span>
            <strong className="t-numeric">
              {Math.max(excludedCount, partialMatchCount)}
            </strong>
            경기는 상세 분석에서 제외
          </span>
        ) : null}
        <span>{t('업데이트')}{updatedLabel}</span>
      </div>
    </details>
  );
}

MetricProvenanceStrip.displayName = "MetricProvenanceStrip";
