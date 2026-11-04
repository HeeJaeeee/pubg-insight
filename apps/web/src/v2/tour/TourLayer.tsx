"use client";
import { useEffect, useRef, useState } from "react";

import { useTranslations } from "@/i18n/useTranslations";
import {
  TOUR_STEPS,
  advance,
  findTarget,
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
    const measure = () => {
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect();
      setBox((b) => (b && b.top === r.top && b.left === r.left && b.width === r.width && b.height === r.height ? b : { top: r.top, left: r.left, width: r.width, height: r.height }));
    };
    const id = window.setInterval(() => {
      if (!el) {
        el = findTarget(step);
        if (el) {
          const narrow = window.matchMedia("(max-width: 720px)").matches;
          el.scrollIntoView({ block: narrow ? "start" : "center", behavior: "auto" });
          if (narrow) window.scrollBy(0, -120);
        } else if ((waited += 200) >= WAIT_MS) {
          window.clearInterval(id);
          update(skipStep(state));
          return;
        }
      }
      measure();
    }, 200);
    return () => {
      window.clearInterval(id);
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
  const cardLeft = Math.min(Math.max(12, box.left), Math.max(12, window.innerWidth - 332));

  return (
    <>
      <div className={styles.dim} aria-hidden="true">
        <div className={styles.hole} style={{ top: box.top - 4, left: box.left - 4, width: box.width + 8, height: box.height + 8 }} />
      </div>
      <div
        className={styles.card}
        role="dialog"
        aria-modal="false"
        aria-label={t("사용법 안내")}
        aria-live="polite"
        data-v2-dark=""
        style={{ top: cardTop, left: cardLeft }}
      >
        <span className={styles.count}>{`${index} / ${total}`}</span>
        <strong className={styles.title}>{t(step.title)}</strong>
        <p className={styles.body}>{t(step.body)}</p>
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
    </>
  );
}
