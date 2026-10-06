"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

import { useProjectReducedMotion } from "@/motion/config";
import { resolveMotionPattern } from "@/motion/patterns";

export interface ObjectTransitionProps {
  /** Object identity: changing this key runs the object transition. */
  objectKey: string;
  children: ReactNode;
}

/**
 * Object identity transition (spatial category): when the object key
 * changes, the whole object (visual + identity + metrics) enters as one
 * continuity change. Reduced motion collapses to the final state — the
 * same information, no spatial offset.
 */
export function ObjectTransition({ objectKey, children }: ObjectTransitionProps) {
  const reduced = useProjectReducedMotion();
  const pattern = resolveMotionPattern("spatial", reduced);

  return (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.div
        data-motion-category="spatial"
        data-motion-reduced={reduced ? "true" : "false"}
        data-object-key={objectKey}
        key={objectKey}
        initial={reduced ? false : { x: pattern.distance }}
        animate={{ x: 0 }}
        exit={reduced ? undefined : { x: -pattern.distance }}
        transition={{ duration: pattern.duration }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

ObjectTransition.displayName = "ObjectTransition";
