export const MOTION_CATEGORIES = [
  "selection",
  "spatial",
  "data",
  "expansion",
  "navigation",
  "progress",
  "feedback",
] as const;

export type MotionCategory = (typeof MOTION_CATEGORIES)[number];

export interface ResolvedMotionPattern {
  /** Final-state transition duration in seconds. */
  duration: number;
  /** Maximum spatial offset used by the pattern in CSS pixels. */
  distance: number;
  /** Whether numeric values may interpolate instead of snapping to final state. */
  interpolateNumbers: boolean;
}

const NORMAL_PATTERNS: Record<MotionCategory, ResolvedMotionPattern> = {
  selection: { duration: 0.18, distance: 0, interpolateNumbers: false },
  spatial: { duration: 0.28, distance: 16, interpolateNumbers: false },
  data: { duration: 0.24, distance: 0, interpolateNumbers: true },
  expansion: { duration: 0.22, distance: 8, interpolateNumbers: false },
  navigation: { duration: 0.3, distance: 20, interpolateNumbers: false },
  progress: { duration: 0.24, distance: 0, interpolateNumbers: true },
  feedback: { duration: 0.16, distance: 0, interpolateNumbers: false },
};

const REDUCED_PATTERN: ResolvedMotionPattern = {
  duration: 0,
  distance: 0,
  interpolateNumbers: false,
};

export function resolveMotionPattern(
  category: MotionCategory,
  reduced: boolean,
): ResolvedMotionPattern {
  return reduced ? REDUCED_PATTERN : NORMAL_PATTERNS[category];
}
