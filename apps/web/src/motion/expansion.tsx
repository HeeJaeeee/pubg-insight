"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

import { useProjectReducedMotion } from "@/motion/config";
import { resolveMotionPattern } from "@/motion/patterns";

export interface ExpansionMotionProps {
  expanded: boolean;
  children: ReactNode;
}

export function ExpansionMotion({ expanded, children }: ExpansionMotionProps) {
  const reduced = useProjectReducedMotion();
  const pattern = resolveMotionPattern("expansion", reduced);

  return (
    <AnimatePresence initial={false}>
      {expanded ? (
        <motion.div
          data-motion-category="expansion"
          data-motion-reduced={reduced ? "true" : "false"}
          initial={reduced ? false : { opacity: 0, height: 0, y: -pattern.distance }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={
            reduced
              ? { opacity: 0 }
              : { opacity: 0, height: 0, y: -pattern.distance }
          }
          transition={{ duration: pattern.duration }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

ExpansionMotion.displayName = "ExpansionMotion";
