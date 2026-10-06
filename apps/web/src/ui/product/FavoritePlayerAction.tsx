"use client";
import { useTranslations } from "@/i18n/useTranslations";
import Link from "next/link";
import React from "react";
import { Action } from "@/ui/primitives";

export interface FavoritePlayerActionProps {
  platform: string;
  accountId?: string | null;
  playerName: string;
  isAuthenticated: boolean;
  isFavorite?: boolean;
  isDefault?: boolean;
  isLoading?: boolean;
  onToggleFavorite: () => void;
  onToggleDefault: () => void;
}

export function FavoritePlayerAction({
  platform,
  accountId,
  playerName,
  isAuthenticated,
  isFavorite = false,
  isDefault = false,
  isLoading = false,
  onToggleFavorite,
  onToggleDefault,
}: FavoritePlayerActionProps) {
    const t = useTranslations();
  if (!isAuthenticated) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
        <Link
          href={`/login?returnTo=/players/${encodeURIComponent(platform)}/${encodeURIComponent(playerName)}`}
          style={{
            fontSize: "0.8125rem",
            color: "var(--color-text-muted)",
            textDecoration: "underline",
            textUnderlineOffset: "3px",
          }}
        >
          로그인 후 즐겨찾기
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
      <Action
        label={isFavorite ? t('즐겨찾기 해제') : "즐겨찾기 추가"}
        tone={isFavorite ? "danger" : "primary"}
        isDisabled={isLoading}
        onClick={onToggleFavorite}
      />
      <Action
        label={isDefault ? t('기본 플레이어 해제') : "기본 플레이어로 설정"}
        tone="default"
        isDisabled={isLoading}
        onClick={onToggleDefault}
      />
    </div>
  );
}

FavoritePlayerAction.displayName = "FavoritePlayerAction";
