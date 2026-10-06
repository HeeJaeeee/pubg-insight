"use client";
import { useTranslations } from "@/i18n/useTranslations";
import React from "react";
import type { AccountPreferences } from "@/api/account";
import { Action, SegmentedControl, Surface } from "@/ui/primitives";
import styles from "@/ui/account/account.module.css";

export interface PersistedPlayerSettingsProps {
  preferences?: AccountPreferences | null;
  isLoading?: boolean;
  onThemeChange: (theme: "system" | "light" | "dark") => void;
  onClearDefaultPlayer: () => void;
}

const THEME_OPTIONS = [
  { value: "system", label: "시스템" },
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
] as const;

export function PersistedPlayerSettings({
  preferences,
  isLoading,
  onThemeChange,
  onClearDefaultPlayer,
}: PersistedPlayerSettingsProps) {
    const t = useTranslations();
  const currentTheme = preferences?.theme_mode ?? "system";
  const defaultPlayer = preferences?.default_player;

  return (
    <Surface title={t('계정 설정')}>
      <div className={styles.accountSection}>
        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>{t('테마')}</span>
          <span className={styles.settingDescription}>
            시스템 기본 설정 또는 명시적 라이트/다크 테마를 선택합니다.
          </span>
          <SegmentedControl
            label={t('테마')}
            value={currentTheme}
            items={THEME_OPTIONS}
            isDisabled={isLoading}
            onChange={(val) => onThemeChange(val as "system" | "light" | "dark")}
          />
        </div>

        <div className={styles.settingRow}>
          <span className={styles.settingLabel}>{t('기본 플레이어')}</span>
          <span className={styles.settingDescription}>
            검색 첫 화면에서 바로 확인할 기본 PUBG 플레이어를 지정합니다.
          </span>
          {defaultPlayer ? (
            <div className={styles.defaultPlayerCard}>
              <div className={styles.playerMeta}>
                <span className={styles.playerName}>{defaultPlayer.player_name}</span>
                <span className={styles.platformBadge}>{defaultPlayer.platform}</span>
              </div>
              <Action
                label={t('기본 플레이어 해제')}
                tone="default"
                isDisabled={isLoading}
                onClick={onClearDefaultPlayer}
              />
            </div>
          ) : (
            <div className={styles.emptyNotice}>
              기본 플레이어가 설정되지 않았습니다.
            </div>
          )}
        </div>
      </div>
    </Surface>
  );
}

PersistedPlayerSettings.displayName = "PersistedPlayerSettings";
