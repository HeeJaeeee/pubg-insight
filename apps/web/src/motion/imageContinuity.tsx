"use client";

import { motion, useAnimationControls } from "motion/react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { useProjectReducedMotion } from "@/motion/config";
import { resolveMotionPattern } from "@/motion/patterns";

export interface ImageContinuityTransitionProps {
  transitionKey: string;
  sourceKey?: string;
  target: string;
  className?: string;
  children: ReactNode;
}

const FINAL_STATE = {
  x: 0,
  y: 0,
  scale: 1,
  opacity: 1,
};

function sourceElement(sourceKey: string): HTMLElement | undefined {
  const candidates = document.querySelectorAll<HTMLElement>(
    "[data-motion-continuity-source]"
  );
  return Array.from(candidates).find(
    (candidate) =>
      candidate.getAttribute("data-motion-continuity-source") === sourceKey
  );
}

/**
 * FLIP-style image continuity owned by the project Motion boundary.
 *
 * The destination remains in normal layout. On a selection change, the target
 * begins from the matching source image's center/scale and resolves into its
 * final geometry. Scaling is uniform so PUBG object silhouettes are never
 * stretched. Reduced motion skips measurement and renders the same final state
 * immediately.
 */
export function ImageContinuityTransition({
  transitionKey,
  sourceKey,
  target,
  className,
  children,
}: ImageContinuityTransitionProps) {
  const reduced = useProjectReducedMotion();
  const pattern = resolveMotionPattern("spatial", reduced);
  const controls = useAnimationControls();
  const targetRef = useRef<HTMLDivElement>(null);
  const previousKey = useRef<string | null>(null);

  useLayoutEffect(() => {
    controls.stop();

    const hadPreviousObject = previousKey.current !== null;
    const objectChanged = previousKey.current !== transitionKey;
    previousKey.current = transitionKey;

    if (reduced || !sourceKey || !hadPreviousObject || !objectChanged) {
      controls.set(FINAL_STATE);
      return;
    }

    const destination = targetRef.current;
    const source = sourceElement(sourceKey);
    if (!destination || !source) {
      controls.set(FINAL_STATE);
      return;
    }

    const sourceRect = source.getBoundingClientRect();
    const targetRect = destination.getBoundingClientRect();
    if (
      sourceRect.width <= 0 ||
      sourceRect.height <= 0 ||
      targetRect.width <= 0 ||
      targetRect.height <= 0
    ) {
      controls.set(FINAL_STATE);
      return;
    }

    const sourceCenterX = sourceRect.left + sourceRect.width / 2;
    const sourceCenterY = sourceRect.top + sourceRect.height / 2;
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const targetCenterY = targetRect.top + targetRect.height / 2;
    const uniformScale = Math.max(
      0.12,
      Math.min(
        1,
        Math.min(
          sourceRect.width / targetRect.width,
          sourceRect.height / targetRect.height
        )
      )
    );

    controls.set({
      x: sourceCenterX - targetCenterX,
      y: sourceCenterY - targetCenterY,
      scale: uniformScale,
      opacity: 0.72,
    });

    void controls.start({
      ...FINAL_STATE,
      transition: {
        duration: pattern.duration,
        ease: [0.2, 0.8, 0.2, 1],
      },
    });
  }, [controls, pattern.duration, reduced, sourceKey, transitionKey]);

  return (
    <motion.div
      ref={targetRef}
      className={className}
      data-motion-category="spatial"
      data-motion-target={target}
      data-motion-continuity-target={sourceKey}
      data-motion-reduced={reduced ? "true" : "false"}
      data-transition-key={transitionKey}
      initial={false}
      animate={controls}
      style={{ transformOrigin: "center center" }}
    >
      {children}
    </motion.div>
  );
}

ImageContinuityTransition.displayName = "ImageContinuityTransition";
