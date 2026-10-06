import { useTranslations } from "@/i18n/useTranslations";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  RecentMatch,
  WeaponAnalyticsCollection,
} from "@/api/product";
import {
  buildAttachmentDenseRows,
  buildWeaponDenseRows,
  type ComparisonSelection,
} from "@/api/statistics";
import { StateNotice } from "@/ui/compositions/StateNotice";
import { AnalysisContextStrip } from "@/ui/statistics/AnalysisContextStrip";
import { ComparisonMatrix } from "@/ui/statistics/ComparisonMatrix";
import { DenseAttachmentTable } from "@/ui/statistics/DenseAttachmentTable";
import { DenseWeaponTable } from "@/ui/statistics/DenseWeaponTable";
import { RecentPlacementChart } from "@/ui/statistics/RecentPlacementChart";
import styles from "@/ui/statistics/statistics.module.css";

export interface DenseStatisticsViewProps {
  player: PlayerSummary;
  matches: readonly RecentMatch[];
  weapons: WeaponAnalyticsCollection;
  attachments?: AttachmentAnalyticsCollection;
  selectedWeaponId: string | null;
  onSelectWeapon: (weaponId: string) => void;
  comparisonSelection: ComparisonSelection;
  onToggleComparison: (operandId: string) => void;
  onClearComparison: () => void;
  comparisonMessage?: string | null;
}

export function DenseStatisticsView(props: DenseStatisticsViewProps) {
    const t = useTranslations();
  const weaponRows = buildWeaponDenseRows(props.weapons);
  const attachmentRows =
    props.selectedWeaponId && props.attachments?.weapon_item_id === props.selectedWeaponId
      ? buildAttachmentDenseRows(props.attachments)
      : [];
  const pending = props.player.state === "pending" || props.weapons.state === "pending";
  const stale =
    props.player.state === "stale" ||
    props.weapons.state === "stale" ||
    props.attachments?.state === "stale";
  const sparse =
    !pending &&
    props.weapons.provenance.sample_size > 0 &&
    props.weapons.provenance.sample_size < 32;

  return (
    <div className={styles.page} data-p18-role="dense-secondary">
      <header className={styles.header}>
        <div className={styles.identity}>
          <h1 className={styles.title}>{t('상세 통계')}</h1>
          <span className={styles.playerLine}>
            {props.player.player_name} {props.player.platform}
          </span>
        </div>
        <span className={styles.muted}>{t('최근 최대 32경기 분석')}</span>
      </header>

      {pending ? (
        <StateNotice
          state="loading"
          detail={t('준비된 경기부터 먼저 보여드립니다.')}
        />
      ) : null}

      {props.player.state === "partial" || props.weapons.state === "partial" ? (
        <p className={styles.stateNotice} role="status">
          일부 경기 기록이 아직 준비되지 않았습니다. 준비된 경기 기준으로 표시합니다.
        </p>
      ) : null}

      {stale ? (
        <StateNotice state="stale" detail={t('저장된 분석 결과는 계속 표시합니다.')} />
      ) : null}

      {sparse ? (
        <StateNotice
          state="sparse"
          detail={`현재 ${props.weapons.provenance.sample_size}경기 기준입니다. 경기 수가 적어 해석에 주의해 주세요.`}
        />
      ) : null}

      <AnalysisContextStrip provenance={props.weapons.provenance} />
      <RecentPlacementChart matches={props.matches} />
      <div className={styles.deferredRegion}>
      <DenseWeaponTable
          rows={weaponRows}
          selectedWeaponId={props.selectedWeaponId}
          onSelectWeapon={props.onSelectWeapon}
          comparisonSelection={props.comparisonSelection}
          onToggleComparison={props.onToggleComparison}
        />

        {props.selectedWeaponId ? (
          <DenseAttachmentTable
            weaponItemId={props.selectedWeaponId}
            rows={attachmentRows}
            comparisonSelection={props.comparisonSelection}
            onToggleComparison={props.onToggleComparison}
          />
        ) : (
          <p className={styles.empty}>{t('파츠 상세 통계를 보려면 무기를 선택하세요.')}</p>
        )}

        {props.comparisonMessage ? (
          <p className={styles.stateNotice} role="status">
            {props.comparisonMessage}
          </p>
        ) : null}

        <ComparisonMatrix
          selection={props.comparisonSelection}
          weaponRows={weaponRows}
          attachmentRows={attachmentRows}
          provenance={
            props.comparisonSelection?.kind === "attachment" && props.attachments
              ? props.attachments.provenance
              : props.weapons.provenance
          }
          onToggleComparison={props.onToggleComparison}
          onClearComparison={props.onClearComparison}
        />
      </div>
    </div>
  );
}
