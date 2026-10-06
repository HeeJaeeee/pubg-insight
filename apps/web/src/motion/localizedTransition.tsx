"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

import { useProjectReducedMotion } from "@/motion/config";
import { ImageContinuityTransition } from "@/motion/imageContinuity";
import { resolveMotionPattern } from "@/motion/patterns";

export interface LocalizedTransitionProps {
  transitionKey: string;
  children: ReactNode;
  continuitySourceKey?: string;
}

/**
 * Moves only the weapon render inside its fixed visual viewport.
 *
 * With a continuity source key, the target resolves from the selected weapon
 * thumbnail's measured geometry. Without a source key it still reaches the
 * same final state without introducing a second animation path.
 */
export function WeaponRenderTransition({
  transitionKey,
  continuitySourceKey,
  children,
}: LocalizedTransitionProps) {
  return (
    <ImageContinuityTransition
      transitionKey={transitionKey}
      sourceKey={continuitySourceKey}
      target="weapon-render"
    >
      {children}
    </ImageContinuityTransition>
  );
}

/**
 * Replaces one metric value at a time inside a clipped metric cell. mode=wait
 * prevents outgoing and incoming numeric text from being readable together.
 */
export function MetricValueTransition({
  transitionKey,
  children,
}: LocalizedTransitionProps) {
  const reduced = useProjectReducedMotion();
  const pattern = resolveMotionPattern("data", reduced);
  const phaseDuration = reduced ? 0 : pattern.duration / 2;

  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.span
        key={transitionKey}
        data-motion-category="data"
        data-motion-target="metric-value"
        data-motion-reduced={reduced ? "true" : "false"}
        initial={reduced ? false : { y: pattern.distance || 8 }}
        animate={{ y: 0 }}
        exit={reduced ? undefined : { y: -(pattern.distance || 8) }}
        transition={{ duration: phaseDuration }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

WeaponRenderTransition.displayName = "WeaponRenderTransition";
MetricValueTransition.displayName = "MetricValueTransition";
