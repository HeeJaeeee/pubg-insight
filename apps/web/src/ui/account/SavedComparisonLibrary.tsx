"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import React from "react";

import type { SavedComparisons } from "@/api/comparison";
import { Action, Surface, Status } from "@/ui/primitives";
import styles from "@/ui/account/account.module.css";

export interface SavedComparisonLibraryProps {
  comparisons?: SavedComparisons | null;
  isLoading?: boolean;
  error?: string | null;
  onDelete: (comparisonId: string) => void;
}

export function SavedComparisonLibrary({
  comparisons,
  isLoading = false,
  error,
  onDelete,
}: SavedComparisonLibraryProps) {
    const t = useTranslations();
  const items = comparisons?.items ?? [];

  return (
    <Surface title={t('저장된 비교')}>
      <div className={styles.accountSection}>
        <p className={styles.settingDescription}>
          상세 통계에서 저장한 비교를 계정에서 확인합니다. 통계 화면으로 이동해도
          저장 당시 선택 항목을 자동으로 복원하지 않습니다.
        </p>

        {error ? <Status tone="danger">{error}</Status> : null}

        {items.length === 0 ? (
          <div className={styles.emptyNotice}>{t('저장된 비교가 없습니다.')}</div>
        ) : (
          <ul className={styles.itemList}>
            {items.map((item) => {

              const playerName = item.player_name?.trim();
              const href = playerName
                ? `/players/${encodeURIComponent(item.platform)}/${encodeURIComponent(
                    playerName,
                  )}/statistics`
                : null;
              const kind = item.comparison_kind === "weapon" ? t('무기') : t('파츠');
              const identity = (
                <>
                  <span className={styles.recipeIdentity}>
                    <strong className={styles.recipeTitle}>{item.title}</strong>
                    <span className={styles.playerName}>
                      {playerName || "플레이어 정보 없음"}
                    </span>
                  </span>
                  <span className={styles.itemDetails}>
                    <span className={styles.platformBadge}>{item.platform}</span>
                    <span>{kind} {item.item_ids.length}개</span>
                  </span>
                </>
              );

              return (
                <li key={item.comparison_id} className={styles.itemCard}>
                  {href ? (
                    <Link
                      href={href}
                      className={styles.itemLink}
                      aria-label={`${item.title} 상세 통계 보기`}
                    >
                      {identity}
                    </Link>
                  ) : (
                    <div className={styles.itemLink}>{identity}</div>
                  )}
                  <Action
                    label={`${item.title} 저장 비교 삭제`}
                    tone="danger"
                    isDisabled={isLoading}
                    onClick={() => onDelete(item.comparison_id)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Surface>
  );
}

SavedComparisonLibrary.displayName = "SavedComparisonLibrary";
