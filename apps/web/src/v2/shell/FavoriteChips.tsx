"use client";
import { useQuery } from "@tanstack/react-query";

import { favoritesQueryOptions } from "@/api/account";
import { useAuthSession } from "@/api/authQuery";
import { useTranslations } from "@/i18n/useTranslations";
import styles from "@/v2/shell/favoriteChips.module.css";

export interface FavoriteTarget {
  platform: string;
  playerName: string;
}

const same = (a: FavoriteTarget, b: FavoriteTarget) => a.platform === b.platform && a.playerName.toLowerCase() === b.playerName.toLowerCase();

/** One-tap picks from the member's favorites (renders nothing when signed out or empty). */
export function FavoriteChips({ onPick, picked = [], full = false, className }: { onPick: (t: FavoriteTarget) => void; picked?: readonly FavoriteTarget[]; full?: boolean; className?: string }) {
  const t = useTranslations();
  const session = useAuthSession();
  const favorites = useQuery(favoritesQueryOptions({ enabled: Boolean(session.data?.session) }));
  const items = (favorites.data?.items ?? []).flatMap((f) => (f.player_name ? [{ platform: f.platform, playerName: f.player_name }] : []));
  if (items.length === 0) return null;
  return (
    <div className={`${styles.chips} ${className ?? ""}`} role="group" aria-label={t("즐겨찾기에서 바로 추가")}>
      <span className={styles.label}>{t("즐겨찾기")}</span>
      {items.map((f) => {
        const target = f;
        const used = picked.some((p) => same(p, target));
        return (
          <button key={`${f.platform}:${f.playerName}`} type="button" className={styles.chip} disabled={used || full} aria-pressed={used} onClick={() => onPick(target)}>
            {f.playerName}
          </button>
        );
      })}
    </div>
  );
}
