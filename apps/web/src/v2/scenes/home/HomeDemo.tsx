"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { AttachmentAnalyticsCollection, WeaponAnalytics } from "@/api/product";
import { resolveWeapon } from "@/v2/assets/registry";
import { buildAttachmentSlots, type LoadoutWeapon } from "@/v2/model/player";
import { AttachmentDetail, LoadoutBench } from "@/v2/scenes/player/LoadoutBench";
import demo from "@/v2/scenes/home/demo-m416.json";
import styles from "@/v2/scenes/home/home.module.css";

const CARD_WIDTH = 320;
const GAP = 8;

type Placement = { left: number; width: number; top?: number; bottom?: number; originX: number };

/**
 * Home demonstration: the real Loadout bench for M416 on example numbers. Nothing moves on its
 * own; clicking a part grows a small analysis card out of that part (non-modal, no backdrop,
 * kept inside the demo). Esc, an outside click or the same part again closes it.
 */
export function HomeDemo() {
    const t = useTranslations();
  const weaponAnalytics = demo.weapon as unknown as WeaponAnalytics;
  const attachments = demo.attachments as unknown as AttachmentAnalyticsCollection;

  const weapon = useMemo<LoadoutWeapon>(
    () => ({
      identity: resolveWeapon(weaponAnalytics.weapon_item_id),
      analytics: weaponAnalytics,
      usageMatches: weaponAnalytics.usage_match_count,
      sampleMatches: weaponAnalytics.provenance?.sample_size ?? 0,
      attackCount: weaponAnalytics.attack_count ?? null,
      hitCount: weaponAnalytics.hit_count ?? null,
      kills: weaponAnalytics.kills,
      damage: weaponAnalytics.damage,
      averagePlacement: weaponAnalytics.average_placement_when_used ?? null,
      top10Rate: weaponAnalytics.top10_rate_when_used ?? null,
      damagePerUse: weaponAnalytics.usage_match_count ? weaponAnalytics.damage / weaponAnalytics.usage_match_count : null,
    }),
    [weaponAnalytics],
  );

  const [selected, setSelected] = useState<string | null>(null);
  const choice = useMemo(
    () => buildAttachmentSlots(attachments).flatMap((g) => g.choices).find((c) => c.identity.id === selected) ?? null,
    [attachments, selected],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Placement | null>(null);

  // chip and narrow-screen rail render the same part twice; use the one that is laid out
  const anchor = useCallback(() => {
    const pressed = [...(rootRef.current?.querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]') ?? [])];
    return pressed.find((b) => b.getClientRects().length > 0) ?? pressed[0] ?? null;
  }, []);

  const close = useCallback(
    (refocus: boolean) => {
      const part = anchor();
      setSelected(null);
      if (refocus) part?.focus();
    },
    [anchor],
  );

  // top-edge parts open the card downward, every other part upward, so it stays over the stage
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!choice || !root) {
      setPlace(null);
      return;
    }
    const measure = () => {
      const part = anchor();
      if (!part) return setPlace(null);
      const r = root.getBoundingClientRect();
      const b = part.getBoundingClientRect();
      const width = Math.min(CARD_WIDTH, r.width);
      const center = b.left + b.width / 2 - r.left;
      const left = Math.min(Math.max(center - width / 2, 0), r.width - width);
      const down = part.closest("[data-chip-edge]")?.getAttribute("data-chip-edge") === "top";
      setPlace({
        left,
        width,
        originX: center - left,
        ...(down ? { top: b.bottom - r.top + GAP } : { bottom: r.bottom - b.top + GAP }),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [choice, anchor]);

  useEffect(() => {
    if (!choice) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target || cardRef.current?.contains(target)) return;
      // a part button toggles by itself (same part closes, another part switches)
      if (rootRef.current?.contains(target) && target.closest("button[aria-pressed]")) return;
      close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [choice, close]);

  return (
    <div ref={rootRef} className={styles.demo}>
      <div className={styles.demoHead}>
        <div>
          <span className={styles.demoName}>{t(weapon.identity.name)}</span>
          <span className={styles.demoClass}>{t(weapon.identity.classLabel ?? "")}</span>
          <span className={styles.demoSample} title={t("검색 전에 보여 주는 예시 데이터입니다．")}>{t("예시")}</span>
        </div>
      </div>

      <LoadoutBench
        weapon={weapon}
        attachments={attachments}
        selectedAttachmentId={selected}
        onSelectAttachment={setSelected}
        compact
        stageOnly
        focus={null}
      />

      {choice && place ? (
        <div
          key={choice.identity.id}
          ref={cardRef}
          role="dialog"
          aria-label={t("{v0} 파츠 분석", { v0: t(choice.identity.name) })}
          className={styles.partPop}
          data-dir={place.top != null ? "down" : "up"}
          style={{
            left: place.left,
            width: place.width,
            top: place.top,
            bottom: place.bottom,
            transformOrigin: `${place.originX}px ${place.top != null ? "top" : "bottom"}`,
          }}
        >
          <button type="button" className={styles.partPopClose} aria-label={t("닫기")} onClick={() => close(true)}>
            ×
          </button>
          <AttachmentDetail choice={choice} weapon={weapon} />
        </div>
      ) : null}
    </div>
  );
}
