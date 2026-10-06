"use client";
import { useTranslations } from "@/i18n/useTranslations";
/**
 * PUBG Insight WeaponAnalyticsScene — the representative visual-direction proof.
 *
 * Object hierarchy: player → weapon selection → weapon stage (official render
 * as the visual anchor) → attachment rail → provenance. All interaction and
 * motion flows through the project UI and motion boundaries only.
 */

import { useId, useState, type ReactNode } from "react";

import { AttachmentRail } from "@/ui/compositions/AttachmentRail";
import { MetricProvenanceStrip } from "@/ui/compositions/MetricProvenanceStrip";
import { PlayerIdentityHeader } from "@/ui/compositions/PlayerIdentityHeader";
import { StateNotice } from "@/ui/compositions/StateNotice";
import { WeaponVisualStage } from "@/ui/compositions/WeaponVisualStage";
import { weaponById } from "@/ui/compositions/weaponRegistry";
import styles from "@/ui/compositions/compositions.module.css";
import { SelectionMotion } from "@/motion";

export interface WeaponDatum {
  weaponId: string;
  weaponName: string;
  weaponClass: string;
  usageRateLabel: string;
  killsLabel: string;
  damageLabel: string;
  placementLabel?: string;
}

export interface AttachmentDatum {
  weaponId: string;
  options: readonly {
    id: string;
    label: string;
    slot?: string;
    selected?: boolean;
  }[];
}

export interface WeaponAnalyticsSceneProps {
  playerName: string;
  platform: string;
  weapons: readonly WeaponDatum[];
  attachments?: readonly AttachmentDatum[];
  provenance: {
    sampleSize: number;
    validMatchCount: number;
    partialMatchCount: number;
    windowLabel: string;
    updatedLabel: string;
    parserVersion: string;
    metricDefinitionVersion: string;
  };
  state?: "normal" | "partial" | "stale";
}

const STATE_COPY = {
  partial: "일부 경기 기록을 제외하고 분석했습니다.",
  stale: "최신 기록을 확인하지 못했습니다.",
} as const;

export function WeaponAnalyticsScene({
  playerName,
  platform,
  weapons,
  attachments = [],
  provenance,
  state = "normal",
}: WeaponAnalyticsSceneProps) {
    const t = useTranslations();
  const [selectedWeaponId, setSelectedWeaponId] = useState(weapons[0]?.weaponId ?? "");
  const [selectedAttachments, setSelectedAttachments] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const rail of attachments) {
      const preset = rail.options.find((option) => option.selected);
      if (preset) initial[rail.weaponId] = preset.id;
    }
    return initial;
  });

  const sceneLabel = useId();
  const selectedWeapon = weapons.find((weapon) => weapon.weaponId === selectedWeaponId) ?? weapons[0];
  const railForWeapon = attachments.find((rail) => rail.weaponId === selectedWeapon?.weaponId);
  const activeAttachmentId = railForWeapon
    ? selectedAttachments[railForWeapon.weaponId] ??
      railForWeapon.options.find((o) => o.selected)?.id
    : undefined;

  const registry = selectedWeapon ? weaponById(selectedWeapon.weaponId) : undefined;

  function selectAttachment(id: string) {
    if (!selectedWeapon) return;
    setSelectedAttachments((prev) => ({ ...prev, [selectedWeapon.weaponId]: id }));
  }

  return (
    <div data-object="scene" className={styles.scene}>
      <PlayerIdentityHeader
        playerName={playerName}
        platform={platform}
        contextLabel={`${provenance.windowLabel} 분석`}
      />

      <div
        role="radiogroup"
        aria-label={t('무기 선택')}
        className={styles.weaponSwitch}
        data-object="weapon-switch"
      >
        {weapons.map((weapon) => {
          const selected = weapon.weaponId === selectedWeaponId;
          return (
            <label
              key={weapon.weaponId}
              className={styles.weaponSwitchCell}
              data-weapon-cell="true"
              data-selected={selected ? "true" : "false"}
            >
              <input
                type="radio"
                className={styles.weaponSwitchInput}
                name={`weapon-switch-${sceneLabel}`}
                value={weapon.weaponId}
                checked={selected}
                onChange={() => setSelectedWeaponId(weapon.weaponId)}
              />
              <span className={styles.weaponSwitchName}>
                {weapon.weaponName}
                <span className={styles.weaponSwitchClass}>{weapon.weaponClass}</span>
              </span>
              <SelectionMotion selected={selected}>
                <span data-selection="true" aria-hidden="true" className={styles.weaponSwitchMark}>
                  ▮
                </span>
              </SelectionMotion>
            </label>
          );
        })}
      </div>

      {selectedWeapon ? (
        <WeaponVisualStage
          weaponId={selectedWeapon.weaponId}
          weaponName={selectedWeapon.weaponName}
          weaponClass={selectedWeapon.weaponClass}
          usageRateLabel={selectedWeapon.usageRateLabel}
          killsLabel={selectedWeapon.killsLabel}
          damageLabel={selectedWeapon.damageLabel}
          placementLabel={selectedWeapon.placementLabel}
        >
          {railForWeapon ? (
            <AttachmentRail
              key={selectedWeapon.weaponId}
              label={`${selectedWeapon.weaponName} 파츠`}
              options={railForWeapon.options.map((option) => ({
                ...option,
                selected: option.id === activeAttachmentId,
              }))}
              onSelect={selectAttachment}
            />
          ) : null}
        </WeaponVisualStage>
      ) : null}

      {state !== "normal" ? (
        <StateNotice
          state={state}
          detail={
            state === "partial"
              ? `${provenance.validMatchCount}/${provenance.sampleSize}경기 반영`
              : `마지막 업데이트 ${provenance.updatedLabel}`
          }
        />
      ) : null}

      <MetricProvenanceStrip {...provenance} />
    </div>
  );
}

WeaponAnalyticsScene.displayName = "WeaponAnalyticsScene";
