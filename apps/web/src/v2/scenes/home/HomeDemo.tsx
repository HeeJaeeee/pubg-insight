"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useEffect, useMemo, useRef, useState } from "react";

import type { AttachmentAnalyticsCollection, WeaponAnalytics } from "@/api/product";
import { resolveWeapon } from "@/v2/assets/registry";
import { buildAttachmentSlots, type LoadoutWeapon } from "@/v2/model/player";
import { AttachmentDetail, LoadoutBench } from "@/v2/scenes/player/LoadoutBench";
import demo from "@/v2/scenes/home/demo-m416.json";
import styles from "@/v2/scenes/home/home.module.css";

/**
 * Home demonstration: the real Loadout bench for M416 on example numbers. Nothing moves on its
 * own; clicking a part opens its analysis in a modal layer above the page (native <dialog>).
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (choice && !d.open) d.showModal();
    else if (!choice && d.open) d.close();
  }, [choice]);

  return (
    <div className={styles.demo}>
      <div className={styles.demoHead}>
        <div>
          <span className={styles.demoName}>{t(weapon.identity.name)}</span>
          <span className={styles.demoClass}>{t(weapon.identity.classLabel ?? "")}</span>
          <span className={styles.demoSample} title={t("검색 전에 보여 주는 예시 데이터입니다．")}>{t("예시")}</span>
        </div>
        <span className={styles.demoHint}>{t("파츠를 눌러 분석 보기")}</span>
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

      <dialog
        ref={dialogRef}
        className={styles.partDialog}
        aria-label={choice ? t("{v0} 파츠 분석", { v0: t(choice.identity.name) }) : undefined}
        onClose={() => setSelected(null)}
        // a click on the backdrop lands on the <dialog> element itself
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        {choice ? (
          <div className={styles.partDialogBody}>
            <div className={styles.partDialogHead}>
              <span className={styles.demoSample}>{t("예시")}</span>
              <span>{t("M416 장착 시 기록")}</span>
              <form method="dialog">
                <button type="submit" className={styles.partDialogClose} aria-label={t("닫기")}>
                  ×
                </button>
              </form>
            </div>
            <AttachmentDetail choice={choice} weapon={weapon} />
            <p className={styles.partDialogNote}>{t("검색하면 내 최근 32경기로 같은 분석을 보여 줍니다．")}</p>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
