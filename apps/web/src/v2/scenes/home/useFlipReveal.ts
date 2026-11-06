"use client";
import { useLayoutEffect, useRef, type RefObject } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)"; // = --v2-ease-out

/**
 * A `.v2-reveal` slot that opens after the first render (late notice, shortcuts) lays out at its final height at
 * once; everything below it then slides from the old position with a transform. Transforms run on the compositor,
 * so the slide stays smooth while the main thread is busy hydrating, unlike animating the slot's height.
 */
export function useFlipReveal(scope: RefObject<HTMLElement | null>) {
  const seen = useRef(new WeakMap<Element, boolean>());
  useLayoutEffect(() => {
    const root = scope.current;
    if (!root) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    for (const slot of root.querySelectorAll<HTMLElement>(".v2-reveal")) {
      const shown = slot.hasAttribute("data-shown");
      const before = seen.current.get(slot);
      seen.current.set(slot, shown);
      if (before !== false || !shown || reduced || typeof slot.animate !== "function") continue;
      slot.setAttribute("data-flip", "");
      const height = slot.getBoundingClientRect().height;
      const fade = slot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: EASE });
      fade.finished.then(() => slot.removeAttribute("data-flip"), () => slot.removeAttribute("data-flip"));
      if (!height) continue;
      for (let node: HTMLElement | null = slot; node && node !== root; node = node.parentElement) {
        for (let next = node.nextElementSibling as HTMLElement | null; next; next = next.nextElementSibling as HTMLElement | null) {
          if (getComputedStyle(next).position === "fixed") continue;
          next.animate([{ transform: `translateY(${-height}px)` }, { transform: "translateY(0)" }], { duration: 420, easing: EASE, composite: "add" });
        }
      }
    }
  });
}
