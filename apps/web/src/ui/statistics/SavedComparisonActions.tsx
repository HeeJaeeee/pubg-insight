"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useState } from "react";
import type { SavedComparison } from "@/api/comparison";
import type { ComparisonSelection } from "@/api/statistics";
import styles from "@/ui/statistics/statistics.module.css";

export interface SavedComparisonActionsProps {
  isAuthenticated: boolean;
  selection: ComparisonSelection;
  accountId: string;
  savedComparisons: readonly SavedComparison[];
  savedComparisonCount?: number;
  error?: string | null;
  isPending?: boolean;
  onSave: (title: string) => void;
  onRename: (comparisonId: string, title: string) => void;
  onDelete: (comparisonId: string) => void;
  onApply: (comparisonId: string) => void;
}

export function SavedComparisonActions({
  isAuthenticated,
  selection,
  accountId,
  savedComparisons,
  savedComparisonCount,
  error,
  isPending = false,
  onSave,
  onRename,
  onDelete,
  onApply,
}: SavedComparisonActionsProps) {
    const t = useTranslations();
  const [title, setTitle] = useState("");
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});
  const canSave = Boolean(selection && selection.itemIds.length >= 2 && accountId);

  if (!isAuthenticated) {
    return (
      <section className={styles.section} aria-labelledby="saved-comparison-title">
        <div className={styles.sectionHeader}>
          <div>
            <h2 id="saved-comparison-title" className={styles.sectionTitle}>
              비교 저장
            </h2>
          </div>
        </div>
        <p className={styles.muted}>{t('비교는 로그인 없이 사용할 수 있습니다.')}</p>
        <p className={styles.empty}>{t('비교 구성을 계정에 저장하려면 로그인하세요.')}</p>
      </section>
    );
  }

  return (
    <section className={styles.section} aria-labelledby="saved-comparison-title">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="saved-comparison-title" className={styles.sectionTitle}>
            {t('저장된 비교')}</h2>
        </div>
        <span className={styles.muted}>{savedComparisonCount ?? savedComparisons.length} / 20</span>
      </div>

      {error ? (
        <p className={styles.stateNotice} role="status">
          {error}
        </p>
      ) : null}

      <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: "var(--space-1)", minWidth: "220px", flex: "1 1 220px" }}>
          <span className={styles.muted}>{t('비교 이름')}</span>
          <input
            aria-label={t('비교 이름')}
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
            style={{
              minHeight: "44px",
              padding: "0 var(--space-3)",
              border: "1px solid var(--color-divider)",
              background: "var(--color-surface-strong)",
              color: "var(--color-text)",
            }}
          />
        </label>
        <button
          className={styles.actionButton}
          type="button"
          disabled={!canSave || !title.trim() || isPending}
          onClick={() => onSave(title.trim())}
        >
          비교 저장
        </button>
      </div>

      {!canSave ? (
        <p className={styles.empty}>{t('같은 종류의 비교 대상 2개 이상을 선택하면 저장할 수 있습니다.')}</p>
      ) : null}

      {savedComparisons.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--space-2)" }}>
          {savedComparisons.map((item) => (
            <li
              key={item.comparison_id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "var(--space-3)",
                padding: "var(--space-3)",
                borderTop: "1px solid var(--color-divider)",
              }}
            >
              <div style={{ minWidth: 0, display: "grid", gap: "var(--space-1)", flex: "1 1 200px" }}>
                <strong>{item.title}</strong>
                <div className={styles.muted}>
                  {item.comparison_kind === "weapon" ? t('무기') : t('파츠')} {item.item_ids.length}개
                </div>
                <input
                  aria-label={`${item.title} 새 이름`}
                  value={renameDrafts[item.comparison_id] ?? item.title}
                  maxLength={80}
                  onChange={(event) =>
                    setRenameDrafts((current) => ({
                      ...current,
                      [item.comparison_id]: event.target.value,
                    }))
                  }
                  style={{
                    minHeight: "44px",
                    padding: "0 var(--space-2)",
                    border: "1px solid var(--color-divider)",
                    background: "var(--color-surface-strong)",
                    color: "var(--color-text)",
                  }}
                />
              </div>
              <div style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap" }}>
                <button
                  className={styles.actionButton}
                  type="button"
                  disabled={isPending}
                  aria-label={`${item.title} 불러오기`}
                  onClick={() => onApply(item.comparison_id)}
                >
                  불러오기
                </button>
                <button
                  className={styles.actionButton}
                  type="button"
                  disabled={
                    isPending ||
                    !(renameDrafts[item.comparison_id] ?? item.title).trim()
                  }
                  aria-label={`${item.title} 이름 변경`}
                  onClick={() =>
                    onRename(
                      item.comparison_id,
                      (renameDrafts[item.comparison_id] ?? item.title).trim()
                    )
                  }
                >
                  이름 변경
                </button>
                <button
                  className={styles.actionButton}
                  type="button"
                  disabled={isPending}
                  aria-label={`${item.title} 삭제`}
                  onClick={() => onDelete(item.comparison_id)}
                >
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>{t('저장된 비교가 없습니다.')}</p>
      )}
    </section>
  );
}
