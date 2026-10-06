"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import React from "react";
import type { RecentPlayerSearches } from "@/api/account";
import { Action, Surface } from "@/ui/primitives";
import styles from "@/ui/account/account.module.css";

export interface RecentPlayerHistoryProps {
  history?: RecentPlayerSearches | null;
  isLoading?: boolean;
  onClearHistory: () => void;
}

export function RecentPlayerHistory({
  history,
  isLoading,
  onClearHistory,
}: RecentPlayerHistoryProps) {
    const t = useTranslations();
  const items = history?.items ?? [];

  return (
    <Surface title={t('최근 검색 기록')}>
      <div className={styles.accountSection}>
        {items.length === 0 ? (
          <div className={styles.emptyNotice}>
            최근 검색 기록이 없습니다.
          </div>
        ) : (
          <>
            <div className={styles.listHeader}>
              <span className={styles.listTitle}>최근 검색한 플레이어 ({items.length}/20)</span>
              <Action
                label={t('기록 삭제')}
                tone="danger"
                isDisabled={isLoading}
                onClick={onClearHistory}
              />
            </div>
            <ul className={styles.itemList}>
              {items.map((item) => (
                <li key={`${item.platform}-${item.account_id}`} className={styles.itemCard}>
                  <Link
                    href={`/players/${encodeURIComponent(item.platform)}/${encodeURIComponent(item.player_name ?? "")}`}
                    className={styles.itemLink}
                  >
                    <span className={styles.playerName}>{item.player_name}</span>
                    <span className={styles.platformBadge}>{item.platform}</span>
                  </Link>
                  <div className={styles.itemDetails}>
                    <span>{item.search_count}회 검색</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Surface>
  );
}

RecentPlayerHistory.displayName = "RecentPlayerHistory";
