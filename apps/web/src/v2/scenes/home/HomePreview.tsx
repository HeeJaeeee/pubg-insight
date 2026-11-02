"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import type { MatchReplay } from "@/api/product";
import { useTranslations } from "@/i18n/useTranslations";
import { ReplayView } from "@/v2/scenes/combat/ReplayView";
import { HomeDemo } from "@/v2/scenes/home/HomeDemo";
import { HomeMapDemo } from "@/v2/scenes/home/HomeMapDemo";
import styles from "@/v2/scenes/home/home.module.css";

/** Trimmed, name-anonymized real match built by tools/make_home_demo_replay.py. */
const DEMO_REPLAY_URL = "/demo/replay-demo.json";

const SLIDES = [
  { key: "replay", label: "2D 리플레이" },
  { key: "parts", label: "무기와 파츠 분석" },
  { key: "map", label: "맵 분석" },
] as const;

/**
 * Home preview (P18 §3 amendment 2026-10-30): a manual three-slide carousel (2D replay, parts, map analysis).
 * Never auto-rotates. Only the visible slide is rendered, so the hidden one cannot take focus
 * and the replay stops when the visitor switches away.
 */
export function HomePreview() {
  const t = useTranslations();
  const [index, setIndex] = useState(0);
  const [replay, setReplay] = useState<MatchReplay | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    fetch(DEMO_REPLAY_URL)
      .then((r) => (r.ok ? (r.json() as Promise<MatchReplay>) : null))
      .then((d) => live && setReplay(d))
      .catch(() => live && setReplay(null));
    return () => {
      live = false;
    };
  }, []);

  // The two slides differ in size: the stage height and the bar width follow the new slide with a short
  // transition (only while switching, so window resizes stay immediate) instead of jumping.
  const slideRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [switching, setSwitching] = useState(false);
  useLayoutEffect(() => {
    const el = slideRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(el.getBoundingClientRect().height));
    observer.observe(el);
    return () => observer.disconnect();
  }, [index]);
  useEffect(() => {
    if (!switching) return;
    const timer = window.setTimeout(() => setSwitching(false), 360);
    return () => window.clearTimeout(timer);
  }, [switching, index]);

  const go = (step: number) => {
    setSwitching(true);
    setIndex((i) => (i + step + SLIDES.length) % SLIDES.length);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    // the replay map (arrows pan it) or the timeline slider already handled the key
    if (e.defaultPrevented || e.target instanceof HTMLInputElement) return;
    // nor while focus is inside the part-analysis card
    if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return;
    if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "ArrowRight") go(1);
  };
  const slide = SLIDES[index]!;

  return (
    <section className={styles.preview} aria-roledescription={t("슬라이드")} aria-label={t("기능 시연")} onKeyDown={onKeyDown} data-switching={switching || undefined}>
      <div className={styles.previewBar} data-narrow={slide.key !== "parts" || undefined}>
        <button type="button" className={styles.previewArrow} onClick={() => go(-1)} aria-label={t("이전 시연")}>
          ‹
        </button>
        <p className={styles.previewTitle} aria-live="polite">
          <strong>{t("PUBG INSIGHT 단독 제공")}</strong>
          <span className="v2-sr-only">{t(slide.label)}</span>
          <span className="v2-num">
            {index + 1} / {SLIDES.length}
          </span>
        </p>
        <button type="button" className={styles.previewArrow} onClick={() => go(1)} aria-label={t("다음 시연")}>
          ›
        </button>
      </div>

      <div className={styles.previewStage} style={height == null ? undefined : { height }}>
      <div key={slide.key} ref={slideRef} className={styles.previewSlide} aria-roledescription={t("슬라이드")} aria-label={`${index + 1} / ${SLIDES.length}: ${t(slide.label)}`}>
        {slide.key === "replay" ? (
          // title, map and controls share the map's width
          <div className={`${styles.demo} ${styles.replayDemo}`}>
            <div className={styles.demoHead}>
              <div>
                <span className={styles.demoName}>{t("2D 리플레이")}</span>
              </div>
            </div>
            {/* reserve the map's square while the demo loads (no layout shift) */}
            {replay === undefined ? <div className={styles.replaySlot} aria-busy="true" /> : <ReplayView replay={replay} demo />}
          </div>
        ) : slide.key === "map" ? (
          <HomeMapDemo />
        ) : (
          <HomeDemo />
        )}
      </div>
      </div>
    </section>
  );
}
