"use client";

/**
 * Single GSAP entry point (ADR 0003 §3: GSAP is confined to src/motion/).
 * Plugins are registered once, client-side only.
 */
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

let registered = false;

export function ensureGsap(): typeof gsap {
  if (!registered && typeof window !== "undefined") {
    gsap.registerPlugin(useGSAP);
    gsap.defaults({ overwrite: "auto" });
    registered = true;
  }
  return gsap;
}

export const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/** True when the OS asks for reduced motion or a test/story forces it via data-v2-reduced on <html>. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  if (document.documentElement.dataset.v2Reduced === "true") return true;
  return window.matchMedia?.(REDUCED_QUERY).matches ?? false;
}

export { gsap, useGSAP };
