"use client";

/**
 * PUBG Insight Action primitive.
 *
 * Wraps Astryx Button (confined to src/ui/) behind a project-owned contract.
 * Astryx supplies the accessibility behavior (accessible name from `label`,
 * disabled semantics, aria-busy loading); PUBG Insight tokens supply identity.
 */

import { Button } from "@astryxdesign/core";
import type { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from "react";

import styles from "@/ui/primitives/primitives.module.css";

export type ActionTone = "default" | "primary" | "danger";

export interface ActionProps {
  /** Accessible + visible label (PUBG Insight UX copy contract). */
  label: string;
  tone?: ActionTone;
  isDisabled?: boolean;
  isLoading?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: ButtonHTMLAttributes<HTMLButtonElement>["type"];
  /** Decorative mark rendered before the label (e.g. an OAuth provider logo); must be aria-hidden. */
  icon?: ReactNode;
}

const TONE_VARIANT: Record<ActionTone, "primary" | "secondary" | "destructive"> = {
  default: "secondary",
  primary: "primary",
  danger: "destructive",
};

export function Action({
  label,
  tone = "default",
  isDisabled,
  isLoading,
  onClick,
  type = "button",
  icon,
}: ActionProps) {
  return (
    <Button
      label={label}
      icon={icon}
      variant={TONE_VARIANT[tone]}
      isDisabled={isDisabled}
      isLoading={isLoading}
      onClick={onClick}
      type={type}
      className={styles.action}
      data-tone={tone}
    />
  );
}

Action.displayName = "Action";
