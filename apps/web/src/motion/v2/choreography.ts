"use client";

/**
 * v2 choreography hooks (ART_DIRECTION §7).
 * Every hook reaches the same final DOM state when reduced motion is requested:
 * it simply skips the tween. Nothing here loops.
 */
import { useEffect, useRef, type RefObject } from "react";

import { ensureGsap, prefersReducedMotion, useGSAP } from "@/motion/v2/gsap";

export const V2_TIMING = {
  entranceStagger: 0.05,
  entranceDuration: 0.5,
  entranceMaxTotal: 0.7,
  numberRoll: 0.6,
  weaponSwap: 0.42,
  lightSweep: 0.7,
  attachmentReveal: 0.26,
} as const;

/**
 * Scene entrance: children marked `data-v2-enter` rise 14px and fade in, once per mount.
 * Order follows DOM order; the total stagger is clamped to entranceMaxTotal.
 */
export function useSceneEntrance(scope: RefObject<HTMLElement | null>, ...dependencies: unknown[]): void {
  useGSAP(
    () => {
      const gsap = ensureGsap();
      const root = scope.current;
      if (!root) return;
      // Only elements that have not entered yet: blocks that mount later (after data arrives,
      // passed in `dependencies`) enter then instead of staying hidden by the pre-entrance CSS.
      const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-v2-enter]:not([data-v2-entered])"));
      if (targets.length === 0) return;
      const markEntered = () => targets.forEach((t) => t.setAttribute("data-v2-entered", ""));
      if (prefersReducedMotion()) {
        markEntered();
        return;
      }
      gsap.set(targets, { autoAlpha: 0 });
      markEntered();
      const stagger = Math.min(
        V2_TIMING.entranceStagger,
        (V2_TIMING.entranceMaxTotal - V2_TIMING.entranceDuration) / Math.max(1, targets.length - 1),
      );
      gsap.fromTo(
        targets,
        { autoAlpha: 0, y: 14 },
        {
          autoAlpha: 1,
          y: 0,
          duration: V2_TIMING.entranceDuration,
          ease: "power3.out",
          stagger,
          clearProps: "transform",
        },
      );
    },
    { scope, dependencies },
  );
}

export interface NumberRollOptions {
  decimals?: number;
  /** Formats the interpolated number; defaults to ko-KR grouping. */
  format?: (value: number) => string;
}

/**
 * Rolls a numeric text node from its previous value (or 0 on first mount) to `value`.
 * The final text is always exactly `format(value)`.
 */
export function useNumberRoll(ref: RefObject<HTMLElement | null>, value: number | null, options: NumberRollOptions = {}): void {
  const previous = useRef<number | null>(null);
  const { decimals = 0 } = options;
  const format =
    options.format ??
    ((v: number) => v.toLocaleString("ko-KR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value === null || !Number.isFinite(value)) {
      el.textContent = "—";
      previous.current = null;
      return;
    }
    const finalText = formatRef.current(value);
    const from = previous.current ?? 0;
    previous.current = value;
    if (prefersReducedMotion() || from === value) {
      el.textContent = finalText;
      return;
    }
    const gsap = ensureGsap();
    const state = { v: from };
    const tween = gsap.to(state, {
      v: value,
      duration: V2_TIMING.numberRoll,
      ease: "power2.out",
      onUpdate: () => {
        el.textContent = formatRef.current(state.v);
      },
      onComplete: () => {
        el.textContent = finalText;
      },
    });
    return () => {
      tween.kill();
      el.textContent = finalText;
    };
  }, [ref, value]);
}

/**
 * One-shot light sweep. `band` is a highlight strip inside a container that is
 * alpha-masked by the weapon render, so the light only ever touches the weapon
 * pixels, never the stage background. Re-runs whenever `key` changes; `delay`
 * lets it start after an object swap lands.
 */
export function useLightSweep(band: RefObject<HTMLElement | null>, key: string | null, delay = 0): void {
  useEffect(() => {
    const el = band.current;
    if (!el || key === null || prefersReducedMotion()) return;
    const gsap = ensureGsap();
    const tl = gsap.timeline({ delay });
    tl.set(el, { xPercent: -110, autoAlpha: 1 });
    tl.to(el, { xPercent: 300, duration: V2_TIMING.lightSweep, ease: "sine.inOut" });
    tl.set(el, { autoAlpha: 0 });
    return () => {
      tl.kill();
      gsap.set(el, { autoAlpha: 0, xPercent: -110 });
    };
  }, [band, key, delay]);
}

/**
 * Object continuity for the dominant stage image (FLIP):
 * when `key` changes, the new stage image starts at the bounding box of the
 * matching `[data-v2-flip-source="<key>"]` element (e.g. the film-strip thumbnail)
 * and travels into place. Stage geometry is never resized (no CLS).
 * Without a source (first mount, deep link) it performs a short localized reveal.
 */
export function useObjectSwap(target: RefObject<HTMLElement | null>, key: string | null): void {
  const first = useRef(true);
  useEffect(() => {
    const el = target.current;
    if (!el || key === null) return;
    const isFirst = first.current;
    first.current = false;
    if (prefersReducedMotion()) return;
    const gsap = ensureGsap();
    const source = document.querySelector<HTMLElement>(`[data-v2-flip-source="${CSS.escape(key)}"]`);
    const targetImg = el.querySelector<HTMLImageElement>("img");
    let tween: gsap.core.Tween | gsap.core.Timeline;
    let flyer: HTMLImageElement | null = null;
    let removeFollow: (() => void) | null = null;
    if (source && targetImg && !isFirst) {
      const from = source.getBoundingClientRect();
      const to = el.getBoundingClientRect();
      if (to.width === 0 || to.height === 0) return;
      // The film strip crops its thumbnail (cover + zoom), so the visible weapon is larger than a contain fit.
      const thumbZoom = Number(source.dataset.v2FlipZoom ?? "1");
      const scale = Math.min(from.width / to.width, from.height / to.height) * thumbZoom;
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);

      // Fly a fixed-position clone in a top layer so no stage clipping or neighbouring
      // UI can cover the object mid-flight; the real stage image appears when it lands.
      flyer = document.createElement("img");
      flyer.src = targetImg.currentSrc || targetImg.src;
      flyer.alt = "";
      flyer.setAttribute("aria-hidden", "true");
      Object.assign(flyer.style, {
        position: "fixed",
        left: `${to.left}px`,
        top: `${to.top}px`,
        width: `${to.width}px`,
        height: `${to.height}px`,
        objectFit: "contain",
        zIndex: "1000",
        pointerEvents: "none",
        filter: getComputedStyle(targetImg).filter,
      } satisfies Partial<CSSStyleDeclaration>);
      document.body.appendChild(flyer);
      gsap.set(el, { autoAlpha: 0 });
      const landed = flyer;
      // The flyer is viewport-fixed: when the page scrolls mid-flight (e.g. a tour step scrolls away right after
      // the click) it must keep following the real stage image, or it lands at the old viewport position.
      const follow = () => {
        const now = el.getBoundingClientRect();
        landed.style.left = `${now.left}px`;
        landed.style.top = `${now.top}px`;
        landed.style.width = `${now.width}px`;
        landed.style.height = `${now.height}px`;
      };
      window.addEventListener("scroll", follow, { passive: true });
      removeFollow = () => window.removeEventListener("scroll", follow);
      tween = gsap
        .timeline({
          onUpdate: follow,
          onComplete: () => {
            removeFollow?.();
            gsap.set(el, { autoAlpha: 1 });
            landed.remove();
          },
        })
        .fromTo(
          landed,
          { x: dx, y: dy, scale, transformOrigin: "50% 50%", opacity: 0.85 },
          { x: 0, y: 0, scale: 1, opacity: 1, duration: V2_TIMING.weaponSwap, ease: "power3.inOut" },
        );
    } else {
      tween = gsap.fromTo(
        el,
        { autoAlpha: 0, x: 24, filter: "blur(6px)" },
        { autoAlpha: 1, x: 0, filter: "blur(0px)", duration: V2_TIMING.weaponSwap, ease: "power3.out", clearProps: "transform,filter" },
      );
    }
    return () => {
      tween.kill();
      removeFollow?.();
      flyer?.remove();
      gsap.set(el, { clearProps: "all" });
    };
  }, [target, key]);
}

/** Localized reveal for a detail panel that opens from a selected slot. */
export function useReveal(target: RefObject<HTMLElement | null>, key: string | null): void {
  useEffect(() => {
    const el = target.current;
    if (!el || key === null || prefersReducedMotion()) return;
    const gsap = ensureGsap();
    const tween = gsap.fromTo(
      el,
      { autoAlpha: 0, x: 12 },
      { autoAlpha: 1, x: 0, duration: V2_TIMING.attachmentReveal, ease: "power2.out", clearProps: "transform" },
    );
    return () => {
      tween.kill();
      gsap.set(el, { clearProps: "all" });
    };
  }, [target, key]);
}
