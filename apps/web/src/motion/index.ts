/**
 * PUBG Insight motion boundary.
 *
 * Product code imports motion behavior from this directory only. Direct
 * `motion` package imports outside `src/motion/**` are prohibited by tests.
 */

export { MotionProvider, useProjectReducedMotion } from "./config";
export type { MotionProviderProps, ReducedMotionMode } from "./config";

export { MOTION_CATEGORIES, resolveMotionPattern } from "./patterns";
export type { MotionCategory, ResolvedMotionPattern } from "./patterns";

export { SelectionMotion, SharedSelectionMotion } from "./selection";
export type { SelectionMotionProps, SharedSelectionMotionProps } from "./selection";

export { ExpansionMotion } from "./expansion";
export type { ExpansionMotionProps } from "./expansion";

export { ObjectTransition } from "./objectTransition";
export type { ObjectTransitionProps } from "./objectTransition";

export { MetricValueTransition, WeaponRenderTransition } from "./localizedTransition";
export type { LocalizedTransitionProps } from "./localizedTransition";

export { ImageContinuityTransition } from "./imageContinuity";
export type { ImageContinuityTransitionProps } from "./imageContinuity";
