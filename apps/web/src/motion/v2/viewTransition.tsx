/// <reference types="react/canary" />
import * as React from "react";
import type { ReactNode, ViewTransitionProps } from "react";

/**
 * Progressive-enhancement wrapper for React's <ViewTransition> (Next App Router ships
 * the React canary build that exports it). Where unavailable (tests, old browsers)
 * children render unchanged, reaching the same final state immediately.
 */
const NativeViewTransition = (React as unknown as { ViewTransition?: React.ComponentType<ViewTransitionProps> })
  .ViewTransition;

export function V2ViewTransition(props: ViewTransitionProps & { children?: ReactNode }) {
  if (!NativeViewTransition) return <>{props.children}</>;
  return <NativeViewTransition {...props} />;
}
