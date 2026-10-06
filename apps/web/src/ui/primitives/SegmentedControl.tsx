"use client";

/**
 * PUBG Insight SegmentedControl primitive.
 *
 * Wraps Astryx SegmentedControl behind a project-owned items contract.
 * Radio-group semantics, keyboard operation, and disabled messaging come from
 * Astryx; feature code consumes this boundary only.
 */

import {
  SegmentedControl as AstryxSegmentedControl,
  SegmentedControlItem as AstryxSegmentedControlItem,
} from "@astryxdesign/core";

import styles from "@/ui/primitives/primitives.module.css";

export interface SegmentedControlItem {
  value: string;
  label: string;
  isDisabled?: boolean;
}

export interface SegmentedControlProps {
  /** Accessible name for the radio group (never rendered visually). */
  label: string;
  value: string;
  items: readonly SegmentedControlItem[];
  onChange: (value: string) => void;
  isDisabled?: boolean;
}

export function SegmentedControl({
  label,
  value,
  items,
  onChange,
  isDisabled,
}: SegmentedControlProps) {
  return (
    <AstryxSegmentedControl
      label={label}
      value={value}
      onChange={onChange}
      isDisabled={isDisabled}
      className={styles.segmented}
    >
      {items.map((item) => (
        <AstryxSegmentedControlItem
          key={item.value}
          value={item.value}
          label={item.label}
          isDisabled={item.isDisabled}
        />
      ))}
    </AstryxSegmentedControl>
  );
}

SegmentedControl.displayName = "SegmentedControl";
