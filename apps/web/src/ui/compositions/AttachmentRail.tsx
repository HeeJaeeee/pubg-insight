"use client";
import { useTranslations } from "@/i18n/useTranslations";
/**
 * PUBG Insight AttachmentRail — weapon equipment slots.
 *
 * Each entry is a weapon slot: the slot identity (총구/하단 레일/탄창/상단
 * 레일) is the contextual eyebrow above the official attachment render and
 * name. Selection is semantic + textual + shape (marker), never color-only.
 */

import { useId } from "react";

import { SelectionMotion, SharedSelectionMotion } from "@/motion";
import { attachmentById, officialAssetUrl } from "@/ui/compositions/weaponRegistry";
import styles from "@/ui/compositions/compositions.module.css";

export interface AttachmentOption {
  id: string;
  label: string;
  slot?: string;
  selected?: boolean;
  assetPath?: string;
}

export interface AttachmentRailProps {
  /** Accessible name describing the weapon this rail belongs to. */
  label: string;
  options: readonly AttachmentOption[];
  onSelect?: (id: string) => void;
}

function assetFor(id: string): string | undefined {
  return attachmentById(id)?.assetPath;
}

export function AttachmentRail({ label, options, onSelect }: AttachmentRailProps) {
    const t = useTranslations();
  const selectionLayoutId = `attachment-selection-${useId()}`;

  return (
    <div data-object="attachment-rail" aria-label={label} className={styles.attachmentRail}>
      <span className={`${styles.railHeading} t-label`}>{t('장착 파츠')}</span>
      <ul className={styles.railList}>
        {options.map((option) => {
          const src = option.assetPath
            ? officialAssetUrl(option.assetPath)
            : assetFor(option.id);
          const displayLabel = option.label;
          return (
            <li
              key={option.id}
              data-object="attachment-slot"
              data-selected={option.selected ? "true" : "false"}
              className={styles.railEntry}
            >
              {option.slot ? (
                <span data-slot-label="true" className={styles.railSlotLabel}>
                  {option.slot}
                </span>
              ) : null}
              <button
                type="button"
                className={styles.railOption}
                aria-pressed={option.selected ? "true" : "false"}
                aria-label={`${option.slot ? option.slot + " " : ""}${displayLabel}`}
                onClick={onSelect ? () => onSelect(option.id) : undefined}
              >
                <SharedSelectionMotion
                  selected={Boolean(option.selected)}
                  layoutId={selectionLayoutId}
                  className={styles.railSharedSelection}
                />
                {src ? (
                  <img
                    className={styles.railThumb}
                    data-motion-continuity-source={`attachment:${option.id}`}
                    src={src}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                  />
                ) : null}
                <span className={styles.railIdentity}>
                  <span data-attachment-name="true">{displayLabel}</span>
                </span>
                <SelectionMotion selected={Boolean(option.selected)}>
                  <span
                    data-selection="true"
                    aria-hidden="true"
                    className={styles.railSelectedMark}
                  >
                    ✓
                  </span>
                </SelectionMotion>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

AttachmentRail.displayName = "AttachmentRail";
