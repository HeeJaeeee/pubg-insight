"use client";

/**
 * PUBG Insight Status primitive.
 *
 * State communication is never color-alone: tone sets the semantic color role
 * AND the message carries the meaning in text. role=status makes state
 * changes announceable without interrupting.
 */

import type { ReactNode } from "react";

import styles from "@/ui/primitives/primitives.module.css";

export type StatusTone = "info" | "positive" | "warning" | "danger";

export interface StatusProps {
  tone: StatusTone;
  children: ReactNode;
}

export function Status({ tone, children }: StatusProps) {
  return (
    <p role="status" data-tone={tone} className={styles.status}>
      {children}
    </p>
  );
}

Status.displayName = "Status";
