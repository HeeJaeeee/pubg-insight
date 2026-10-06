"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { useProjectReducedMotion } from "@/motion/config";
import { resolveMotionPattern } from "@/motion/patterns";

export interface SelectionMotionProps {
  selected: boolean;
  children: ReactNode;
}

export interface SharedSelectionMotionProps {
  selected: boolean;
  layoutId: string;
  className?: string;
  children?: ReactNode;
}

export function SelectionMotion({ selected, children }: SelectionMotionProps) {
  const reduced = useProjectReducedMotion();
  const pattern = resolveMotionPattern("selection", reduced);

  return (
    <motion.span
      aria-hidden="true"
      data-motion-category="selection"
      data-motion-reduced={reduced ? "true" : "false"}
      data-selected={selected ? "true" : "false"}
      initial={false}
      animate={{ opacity: selected ? 1 : 0 }}
      transition={{ duration: pattern.duration }}
    >
      {children}
    </motion.span>
  );
}

SelectionMotion.displayName = "SelectionMotion";

export function SharedSelectionMotion({
  selected,
  layoutId,
  className,
  children,
}: SharedSelectionMotionProps) {
  const reduced = useProjectReducedMotion();
  const pattern = resolveMotionPattern("selection", reduced);

  if (!selected) return null;

  return (
    <motion.span
      aria-hidden="true"
      className={className}
      data-motion-category="selection"
      data-motion-reduced={reduced ? "true" : "false"}
      data-shared-selection="true"
      layoutId={layoutId}
      initial={false}
      transition={{ layout: { duration: pattern.duration } }}
    >
      {children}
    </motion.span>
  );
}

SharedSelectionMotion.displayName = "SharedSelectionMotion";
