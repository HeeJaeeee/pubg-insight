"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import React from "react";
import type { FavoritePlayers as FavoritePlayersType } from "@/api/account";
import { Action, Surface } from "@/ui/primitives";
import styles from "@/ui/account/account.module.css";

export interface FavoritePlayersProps {
  favorites?: FavoritePlayersType | null;
  isLoading?: boolean;
  onRemoveFavorite: (platform: string, accountId: string) => void;
}

export function FavoritePlayers({
  favorites,
  isLoading,
  onRemoveFavorite,
}: FavoritePlayersProps) {
    const t = useTranslations();
  const items = favorites?.items ?? [];

  return (
    <Surface title={t('즐겨찾는 플레이어')}>
      <div className={styles.accountSection}>
        {items.length === 0 ? (
          <div className={styles.emptyNotice}>
            즐겨찾는 플레이어가 없습니다.
          </div>
        ) : (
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
                  <Action
                    label={t('즐겨찾기 해제')}
                    tone="danger"
                    isDisabled={isLoading}
                    onClick={() => onRemoveFavorite(item.platform, item.account_id)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Surface>
  );
}

FavoritePlayers.displayName = "FavoritePlayers";
