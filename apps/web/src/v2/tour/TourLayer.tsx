"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useTranslations } from "@/i18n/useTranslations";
import {
  TOUR_STEPS,
  advance,
  findTarget,
  holeGeometry,
  loadState,
  markTourSeen,
  progress,
  reconcile,
  saveState,
  skipStep,
  startState,
  tourSeen,
  type TourPage,
  type TourState,
} from "@/v2/tour/tour";
import styles from "@/v2/tour/tour.module.css";

const WAIT_MS = 6000;

/** Card copy: `**bold**` spans and line breaks (the copy is a translation key, so the markup lives in it). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i > 0 ? <br /> : null}
          {line.split("**").map((part, j) => (j % 2 === 1 ? <strong key={j}>{part}</strong> : part))}
        </Fragment>
      ))}
    </>
  );
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * First-visit tour over the player and match pages. Cookie `pi_tour=v1` (set on finish or skip) keeps it from
 * returning; the step lives in sessionStorage. The dimming layer never blocks the page.
 */
export function TourLayer({ page, player, enabled = true }: { page: TourPage; player: string; enabled?: boolean }) {
  const t = useTranslations();
  const [state, setState] = useState<TourState | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const stateRef = useRef<TourState | null>(null);
  stateRef.current = state;

  const update = (next: TourState | null) => {
    if (next) saveState(next);
    else markTourSeen();
    setState(next);
  };

  // decide after mount (the cookie is not known on the server) whether a tour is running here
  useEffect(() => {
    if (!enabled || tourSeen()) return;
    let s = loadState();
    if (!s || s.player !== player) s = page === "player" ? startState(player) : null;
    if (!s) return;
    s = reconcile(s, page);
    saveState(s);
    setState(s);
  }, [enabled, page, player]);

  const step = state ? TOUR_STEPS[state.step] : undefined;
  const here = Boolean(step && step.page === page);

  // find and track the target; a target that never appears means the step does not apply
  useEffect(() => {
    if (!state || !step || !here) return;
    let el: HTMLElement | null = null;
    let waited = 0;
    let frame = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const measure = () => {
      // the page may swap the target node while it loads (skeleton -> real panel): follow the live one
      if (el && !el.isConnected) el = findTarget(step);
      if (!el) return;
      const r = el.getBoundingClientRect();
      setBox((b) => (b && b.top === r.top && b.left === r.left && b.width === r.width && b.height === r.height ? b : { top: r.top, left: r.left, width: r.width, height: r.height }));
    };
    // follow the target every frame so the highlight rides along while the page scrolls smoothly
    const follow = () => {
      measure();
      frame = window.requestAnimationFrame(follow);
    };
    const id = window.setInterval(() => {
      if (el) {
        measure();
        return;
      }
      el = findTarget(step);
      if (el) {
        const narrow = window.matchMedia("(max-width: 720px)").matches;
        const behavior = calm ? "auto" : "smooth";
        if (narrow) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 120), behavior });
        else el.scrollIntoView({ block: "center", behavior });
        follow();
      } else if ((waited += 200) >= WAIT_MS) {
        window.clearInterval(id);
        update(skipStep(state));
      }
    }, 200);
    // frames only run while the pane is visible and scrolling is smooth; scroll/resize/interval keep the hole exact otherwise
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.clearInterval(id);
      window.cancelAnimationFrame(frame);
      setBox(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.step, here]);

  // clicking the highlighted element advances (the click itself still goes through)
  useEffect(() => {
    if (!state || !step || !here || step.mode !== "click") return;
    const onClick = (e: MouseEvent) => {
      const el = findTarget(step);
      const cur = stateRef.current;
      if (!el || !cur || !(e.target instanceof Node) || !el.contains(e.target)) return;
      update(advance(cur));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.step, here]);

  // Whatever the geometry says, a pointer event outside the highlighted element and the card never reaches the page.
  useEffect(() => {
    if (!state || !step || !here) return;
    const block = (e: Event) => {
      const el = findTarget(step);
      const target = e.target;
      if (!(target instanceof Node)) return;
      if ((el && el.contains(target)) || (target instanceof Element && target.closest("[data-v2-tour-card]"))) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const events = ["click", "dblclick", "pointerdown", "mousedown", "mouseup", "touchstart", "contextmenu"];
    for (const name of events) document.addEventListener(name, block, true);
    return () => {
      for (const name of events) document.removeEventListener(name, block, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.step, here]);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") update(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state !== null]);

  if (!state || !step || !here || !box) return null;
  const { index, total } = progress(state);
  const below = box.top + box.height + 200 < window.innerHeight;
  const cardTop = below ? box.top + box.height + 14 : Math.max(12, box.top - 14 - 168);
  const { ring, panes } = holeGeometry(box, window.innerWidth, window.innerHeight);
  const cardLeft = Math.min(Math.max(12, box.left), Math.max(12, window.innerWidth - 332));

  // portal to the v2 root (not an inner scene): it carries the theme tokens, and no scene transform can reach it
  return createPortal(
    <>
      <div className={styles.dim} aria-hidden="true">
        {/* four panes around the highlighted element swallow clicks on the dark area; the element itself stays live */}
        <div className={styles.pane} style={{ top: 0, left: 0, right: 0, height: panes.above.height }} />
        <div className={styles.pane} style={{ top: panes.left.top, left: 0, width: panes.left.width, height: panes.left.height }} />
        <div className={styles.pane} style={{ top: panes.right.top, left: panes.right.left, right: 0, height: panes.right.height }} />
        <div className={styles.pane} style={{ top: panes.below.top, left: 0, right: 0, bottom: 0 }} />
        <div className={styles.hole} style={ring} />
      </div>
      <div
        className={styles.card}
        role="dialog"
        aria-modal="false"
        aria-label={t("사용법 안내")}
        aria-live="polite"
        data-v2-dark=""
        data-v2-tour-card=""
        style={{ top: cardTop, left: cardLeft }}
      >
        <span className={styles.count}>{`${index} / ${total}`}</span>
        <strong className={styles.title}>{t(step.title)}</strong>
        <p className={styles.body}>
          <Rich text={t(step.body)} />
        </p>
        <div className={styles.actions}>
          {step.mode === "next" ? (
            <button type="button" className={styles.primary} onClick={() => update(advance(state))}>
              {t("다음")}
            </button>
          ) : null}
          {step.mode === "finish" ? (
            <button type="button" className={styles.primary} onClick={() => update(null)}>
              {t("끝내기")}
            </button>
          ) : null}
          {step.mode !== "finish" ? (
            <button type="button" className={styles.quiet} onClick={() => update(null)}>
              {t("건너뛰기")}
            </button>
          ) : null}
        </div>
      </div>
    </>,
    document.querySelector<HTMLElement>("[data-v2-root]") ?? document.body,
  );
}
