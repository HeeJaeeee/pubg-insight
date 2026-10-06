import { useTranslations } from "@/i18n/useTranslations";
import type { ComparisonSelection, WeaponDenseRow } from "@/api/statistics";
import { StateNotice } from "@/ui/compositions/StateNotice";
import { weaponIdentityById } from "@/ui/compositions/weaponRegistry";
import styles from "@/ui/statistics/statistics.module.css";

export interface DenseWeaponTableProps {
  rows: readonly WeaponDenseRow[];
  selectedWeaponId: string | null;
  onSelectWeapon: (weaponId: string) => void;
  comparisonSelection: ComparisonSelection;
  onToggleComparison: (operandId: string) => void;
}

function percent(value: number | null): string {
  return value == null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function placement(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(1)}위`;
}

function weaponIdentity(weaponItemId: string) {
  const known = weaponIdentityById(weaponItemId);
  return {
    displayName: known?.displayName ?? "알 수 없는 무기",
  };
}

export function DenseWeaponTable({
  rows,
  selectedWeaponId,
  onSelectWeapon,
  comparisonSelection,
  onToggleComparison,
}: DenseWeaponTableProps) {
    const t = useTranslations();
  return (
    <section className={styles.section} aria-labelledby="weapon-statistics-title">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="weapon-statistics-title" className={styles.sectionTitle}>
            {t('무기 상세 통계')}</h2>
        </div>
        <span className={styles.muted}>{t('최근 경기 기준')}</span>
      </div>

      {rows.length === 0 ? (
        <StateNotice state="empty" detail={t('무기 분석 데이터가 없습니다.')} />
      ) : (
        <div className={styles.tableWrap} role="region" tabIndex={0} aria-label={t('무기 상세 통계 표 (좌우 방향키로 표 스크롤 가능)')}>
          <table className={styles.table} aria-label={t('무기 상세 통계')}>
          <thead>
            <tr>
              <th scope="col">{t('무기')}</th>
              <th scope="col">{t('사용 경기')}</th>
              <th scope="col">{t('유효 경기')}</th>
              <th scope="col">{t('사용률')}</th>
              <th scope="col">{t('킬')}</th>
              <th scope="col">{t('대미지')}</th>
              <th scope="col">{t('평균 배치')}</th>
              <th scope="col">Top 10</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const identity = weaponIdentity(row.weaponItemId);
              const selected = row.weaponItemId === selectedWeaponId;
              const compared =
                comparisonSelection?.kind === "weapon" &&
                comparisonSelection.itemIds.includes(row.weaponItemId);
              return (
                <tr key={row.weaponItemId} className={selected ? styles.selectedRow : undefined}>
                  <td>
                    <div className={styles.itemIdentity}>
                      <span className={styles.itemName}>{identity.displayName}</span>
                      <div style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap" }}>
                        <button
                          className={styles.actionButton}
                          type="button"
                          onClick={() => onSelectWeapon(row.weaponItemId)}
                          aria-pressed={selected}
                          aria-label={`${identity.displayName} 파츠 보기`}
                        >
                          파츠 보기
                        </button>
                        <button
                          className={styles.actionButton}
                          type="button"
                          onClick={() => onToggleComparison(row.weaponItemId)}
                          aria-pressed={compared}
                          aria-label={
                            compared
                              ? `${identity.displayName} 비교 선택 해제`
                              : `${identity.displayName} 비교에 추가`
                          }
                        >
                          {compared ? "비교에서 제거" : "비교에 추가"}
                        </button>
                      </div>
                    </div>
                  </td>
                  <td>{row.usageMatchCount}</td>
                  <td>{row.validMatchCount}</td>
                  <td className={row.usageRate == null ? styles.nullValue : undefined}>
                    {percent(row.usageRate)}
                  </td>
                  <td>{row.kills}</td>
                  <td>{row.damage.toLocaleString()}</td>
                  <td className={row.averagePlacementWhenUsed == null ? styles.nullValue : undefined}>
                    {placement(row.averagePlacementWhenUsed)}
                  </td>
                  <td className={row.top10RateWhenUsed == null ? styles.nullValue : undefined}>
                    {percent(row.top10RateWhenUsed)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
