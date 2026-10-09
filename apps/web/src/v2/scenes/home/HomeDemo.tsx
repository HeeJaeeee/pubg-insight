"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useMemo, useState } from "react";

import type { AttachmentAnalyticsCollection, WeaponAnalytics } from "@/api/product";
import { resolveWeapon } from "@/v2/assets/registry";
import type { LoadoutWeapon } from "@/v2/model/player";
import { LoadoutBench } from "@/v2/scenes/player/LoadoutBench";
import demo from "@/v2/scenes/home/demo-m416.json";
import styles from "@/v2/scenes/home/home.module.css";

/**
 * Home demonstration: the real Loadout bench for M416. Nothing moves on its own; clicking a
 * part (or its slot) highlights it and shows its analysis.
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

  return (
    <div className={styles.demo}>
      <div className={styles.demoHead}>
        <div>
          <span className={styles.demoName}>{t(weapon.identity.name)}</span>
          <span className={styles.demoClass}>{t(weapon.identity.classLabel ?? "")}</span>
          <span className={styles.demoSample} title={t("검색 전에 보여 주는 샘플 전적입니다.")}>{t("예시")}</span>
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
    </div>
  );
}
