"use client";

import { useEffect } from "react";

const USER_SCROLL = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Lands on `#<anchor>` once async content is ready. A plain hash link cannot do this: the target
 * does not exist when the navigation happens, the router may scroll after us, and content above
 * keeps growing while data and images load. The target is re-aligned while the layout settles
 * (≤ 2 s) and the user has not scrolled; the hash is then dropped so later in-page selections
 * never re-trigger the jump. Effect cleanup (unmount, React dev double-invoke) only detaches.
 */
export function useAnchorLanding(anchor: string, ready: boolean) {
  useEffect(() => {
    if (!ready || typeof window === "undefined" || window.location.hash !== `#${anchor}`) return;
    let active = true;
    let frame = 0;
    const align = () => {
      if (!active) return;
      document.getElementById(anchor)?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior });
    };
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(align);
    });
    const detach = () => {
      active = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      retries.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(finish);
      for (const type of USER_SCROLL) window.removeEventListener(type, finishNow);
    };
    const finishNow = () => {
      detach();
      if (window.location.hash === `#${anchor}`) {
        history.replaceState(history.state, "", window.location.pathname + window.location.search);
      }
    };
    observer.observe(document.body);
    for (const type of USER_SCROLL) window.addEventListener(type, finishNow, { passive: true });
    frame = requestAnimationFrame(align);
    const retries = [60, 180, 400, 800, 1400].map((ms) => window.setTimeout(align, ms));
    const finish = window.setTimeout(finishNow, 2000);
    return detach;
  }, [anchor, ready]);
}
