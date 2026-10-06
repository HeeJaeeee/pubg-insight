"use client";

import { createContext, useContext, type ReactNode } from "react";
import { MotionConfig, useReducedMotion } from "motion/react";

export type ReducedMotionMode = "user" | "always" | "never";

export interface MotionProviderProps {
  children: ReactNode;
  reducedMotion?: ReducedMotionMode;
}

const ProjectReducedMotionContext = createContext<boolean | undefined>(undefined);

export function MotionProvider({
  children,
  reducedMotion = "user",
}: MotionProviderProps) {
  const systemReducedMotion = Boolean(useReducedMotion());
  const reduced =
    reducedMotion === "always" ||
    (reducedMotion === "user" && systemReducedMotion);

  return (
    <ProjectReducedMotionContext.Provider value={reduced}>
      <MotionConfig reducedMotion={reducedMotion}>{children}</MotionConfig>
    </ProjectReducedMotionContext.Provider>
  );
}

export function useProjectReducedMotion(): boolean {
  const inherited = useContext(ProjectReducedMotionContext);
  const systemReducedMotion = Boolean(useReducedMotion());
  return inherited ?? systemReducedMotion;
}

MotionProvider.displayName = "MotionProvider";
