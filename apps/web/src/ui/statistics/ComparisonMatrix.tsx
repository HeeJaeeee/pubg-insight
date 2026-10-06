import { useTranslations } from "@/i18n/useTranslations";
import type { AnalysisProvenance } from "@/api/product";
import type {
  AttachmentDenseRow,
  ComparisonSelection,
  WeaponDenseRow,
} from "@/api/statistics";
import { StateNotice } from "@/ui/compositions/StateNotice";
import {
  attachmentById,
  weaponIdentityById,
} from "@/ui/compositions/weaponRegistry";
import styles from "@/ui/statistics/statistics.module.css";

export interface ComparisonMatrixProps {
  selection: ComparisonSelection;
  weaponRows: readonly WeaponDenseRow[];
  attachmentRows: readonly AttachmentDenseRow[];
  provenance: AnalysisProvenance;
  onToggleComparison: (operandId: string) => void;
  onClearComparison: () => void;
}

function percent(value: number | null): string {
  return value == null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function placement(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(1)}위`;
}

function weaponName(itemId: string): string {
  return weaponIdentityById(itemId)?.displayName ?? "정보 없음";
}

function attachmentName(itemId: string): string {
  return attachmentById(itemId)?.displayName ?? "정보 없음";
}

export function ComparisonMatrix({
  selection,
  weaponRows,
  attachmentRows,
  provenance,
  onToggleComparison,
  onClearComparison,
}: ComparisonMatrixProps) {
    const t = useTranslations();
  if (selection === null) {
    return null;
  }

  const selectedCount = selection.itemIds.length;
  if (selectedCount < 2) {
    return (
      <section className={styles.section} aria-labelledby="comparison-title">
        <div className={styles.sectionHeader}>
          <div>

            <h2 id="comparison-title" className={styles.sectionTitle}>
              비교
            </h2>
          </div>
          <button className={styles.actionButton} type="button" onClick={onClearComparison}>
            비교 지우기
          </button>
        </div>
        <p className={styles.empty} role="status">
          같은 종류의 항목을 한 개 더 선택하면 비교표가 표시됩니다.
        </p>
      </section>
    );
  }

  const isWeapon = selection.kind === "weapon";
  const weaponOperands = isWeapon
    ? selection.itemIds
        .map((itemId) => weaponRows.find((row) => row.weaponItemId === itemId))
        .filter((row): row is WeaponDenseRow => row !== undefined)
    : [];
  const attachmentOperands = !isWeapon
    ? selection.itemIds
        .map((itemId) => attachmentRows.find((row) => row.attachmentItemId === itemId))
        .filter((row): row is AttachmentDenseRow => row !== undefined)
    : [];
  const operands = isWeapon ? weaponOperands : attachmentOperands;
  const label = isWeapon ? "무기 비교" : "파츠 비교";

  if (operands.length !== selectedCount) {
    return (
      <section className={styles.section} aria-labelledby="comparison-title">
        <div className={styles.sectionHeader}>
          <div>

            <h2 id="comparison-title" className={styles.sectionTitle}>
              {label}
            </h2>
          </div>
          <button className={styles.actionButton} type="button" onClick={onClearComparison}>
            비교 지우기
          </button>
        </div>
        <StateNotice
          state="partial"
          detail={t('비교할 항목 일부가 현재 분석 데이터에서 사라졌습니다. 비교를 다시 선택하세요.')}
        />
      </section>
    );
  }

  return (
    <section className={styles.section} aria-labelledby="comparison-title">
      <div className={styles.sectionHeader}>
        <div>

          <h2 id="comparison-title" className={styles.sectionTitle}>
            {label}
          </h2>
        </div>
        <button className={styles.actionButton} type="button" onClick={onClearComparison}>
          비교 지우기
        </button>
      </div>

      <p className={styles.muted}>
        {t('최근')}{provenance.valid_match_count}경기 분석
      </p>

      <div className={styles.tableWrap} role="region" tabIndex={0} aria-label={`${label} 표 (좌우 방향키로 표 스크롤 가능)`}>
        <table className={styles.table} aria-label={label}>
          <thead>
            <tr>
              <th scope="col">{t('지표')}</th>
              {operands.map((row) => {
                const itemId = isWeapon
                  ? (row as WeaponDenseRow).weaponItemId
                  : (row as AttachmentDenseRow).attachmentItemId;
                const name = isWeapon ? weaponName(itemId) : attachmentName(itemId);
                return (
                  <th scope="col" key={itemId}>
                    <div className={styles.itemIdentity}>
                      <span className={styles.itemName}>{name}</span>
                      <button
                        className={styles.actionButton}
                        type="button"
                        onClick={() => onToggleComparison(itemId)}
                        aria-label={`${name} 비교에서 제거`}
                      >
                        제거
                      </button>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {isWeapon ? (
              <>
                <tr>
                  <th scope="row">{t('사용 경기 / 유효 경기')}</th>
                  {weaponOperands.map((row) => <td key={row.weaponItemId}>{row.usageMatchCount} / {row.validMatchCount}</td>)}
                </tr>
                <tr>
                  <th scope="row">{t('사용률')}</th>
                  {weaponOperands.map((row) => <td key={row.weaponItemId}>{percent(row.usageRate)}</td>)}
                </tr>
                <tr>
                  <th scope="row">{t('킬')}</th>
                  {weaponOperands.map((row) => <td key={row.weaponItemId}>{row.kills}</td>)}
                </tr>
                <tr>
                  <th scope="row">{t('대미지')}</th>
                  {weaponOperands.map((row) => <td key={row.weaponItemId}>{row.damage.toLocaleString()}</td>)}
                </tr>
                <tr>
                  <th scope="row">{t('평균 배치')}</th>
                  {weaponOperands.map((row) => <td key={row.weaponItemId}>{placement(row.averagePlacementWhenUsed)}</td>)}
                </tr>
                <tr>
                  <th scope="row">Top 10</th>
                  {weaponOperands.map((row) => <td key={row.weaponItemId}>{percent(row.top10RateWhenUsed)}</td>)}
                </tr>
              </>
            ) : (
              <>
                <tr>
                  <th scope="row">{t('장착 경기 / 무기 사용 경기')}</th>
                  {attachmentOperands.map((row) => <td key={row.attachmentItemId}>{row.attachmentUsageMatchCount} / {row.weaponUsageMatchCount}</td>)}
                </tr>
                <tr>
                  <th scope="row">{t('장착률')}</th>
                  {attachmentOperands.map((row) => <td key={row.attachmentItemId}>{percent(row.attachmentUsageRate)}</td>)}
                </tr>
                <tr>
                  <th scope="row">{t('평균 배치')}</th>
                  {attachmentOperands.map((row) => <td key={row.attachmentItemId}>{placement(row.averagePlacementWhenUsed)}</td>)}
                </tr>
                <tr>
                  <th scope="row">Top 10</th>
                  {attachmentOperands.map((row) => <td key={row.attachmentItemId}>{percent(row.top10RateWhenUsed)}</td>)}
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
