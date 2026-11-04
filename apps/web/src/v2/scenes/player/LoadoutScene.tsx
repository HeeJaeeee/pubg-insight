"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useRef, useState, type ReactNode } from "react";

import { useSceneEntrance } from "@/motion/v2";
import type { AttachmentAnalyticsCollection } from "@/api/product";
import { UnknownGlyph } from "@/v2/assets/UnknownGlyph";
import { Label } from "@/v2/foundation/primitives";
import { fmt, type LoadoutModel, type LoadoutWeapon } from "@/v2/model/player";
import { LoadoutBench } from "@/v2/scenes/player/LoadoutBench";
import styles from "@/v2/scenes/player/loadout.module.css";

export interface LoadoutSceneProps {
  model: LoadoutModel;
  /** Attachment analytics for a weapon: undefined = loading, null = unavailable. */
  attachmentsFor: (weaponId: string) => AttachmentAnalyticsCollection | null | undefined;
  selectedWeaponId?: string | null;
  onSelectWeapon?: (weaponId: string) => void;
  selectedAttachmentId?: string | null;
  onSelectAttachment?: (attachmentId: string | null) => void;
  /** Context carried from a Match ("이 경기에서 사용"). */
  contextLabel?: string | null;
  /** Recent patch badge for the selected weapon (player page only). */
  weaponBadge?: (weaponId: string) => ReactNode;
}

/** Film-strip thumbnails show the whole render (contain, no zoom); the fly-over starts at this visual scale. */
const FILM_ZOOM = "1.2";

export function LoadoutScene({
  model,
  attachmentsFor,
  selectedWeaponId,
  onSelectWeapon,
  selectedAttachmentId,
  onSelectAttachment,
  contextLabel,
  weaponBadge,
}: LoadoutSceneProps) {
    const t = useTranslations();
  const scope = useRef<HTMLElement>(null);
  const [localWeapon, setLocalWeapon] = useState<string | null>(null);
  const [localAttachment, setLocalAttachment] = useState<string | null>(null);
  useSceneEntrance(scope);

  const weaponId = selectedWeaponId ?? localWeapon ?? model.combat[0]?.identity.id ?? null;
  const weapon: LoadoutWeapon | undefined =
    model.combat.find((w) => w.identity.id === weaponId) ?? model.utility.find((w) => w.identity.id === weaponId);
  const attachmentId = selectedAttachmentId !== undefined ? selectedAttachmentId : localAttachment;

  function selectWeapon(id: string) {
    if (id === weaponId) return;
    setLocalWeapon(id);
    setLocalAttachment(null);
    onSelectWeapon?.(id);
    onSelectAttachment?.(null);
  }
  function selectAttachment(id: string | null) {
    setLocalAttachment(id);
    onSelectAttachment?.(id);
  }

  if (!weapon) {
    return (
      <section ref={scope} className={styles.scene} aria-labelledby="v2-loadout-title">
        <header className={styles.head}>
          <h2 id="v2-loadout-title" className={styles.title}>
            {t("교전 기록이 아직 없습니다")}</h2>
        </header>
      </section>
    );
  }

  const identity = weapon.identity;

  return (
    <section ref={scope} className={styles.scene} aria-labelledby="v2-loadout-title" id="loadout">
      <header className={styles.head} data-v2-enter>
        <div>
          <h2 id="v2-loadout-title" className={styles.title}>
            {t("총 및 파츠 분석")}</h2>
        </div>
        {contextLabel ? <p className={styles.context}>{t(contextLabel)}</p> : null}
      </header>

      <div className={styles.nameplate} data-v2-enter data-v2-tour="nameplate">
        <span className={styles.weaponName} aria-live="polite">
          {t(identity.name)}
        </span>
        {weaponBadge?.(identity.id)}
      </div>

      <div data-v2-enter>
        <LoadoutBench
          weapon={weapon}
          attachments={attachmentsFor(identity.id)}
          selectedAttachmentId={attachmentId}
          onSelectAttachment={selectAttachment}
        />
      </div>

      <div className={styles.strip} role="group" aria-label={t('무기 선택')} data-v2-enter>
        {model.combat.map((w) => {

          const img = w.identity.render ?? w.identity.icon;
          return (
            <button
              key={w.identity.id}
              type="button"
              className={styles.film}
              data-v2-tour="weapon"
              aria-pressed={w.identity.id === identity.id}
              onClick={() => selectWeapon(w.identity.id)}
              data-unknown={!w.identity.known}
            >
              <span className={styles.filmImage} data-kind={w.identity.render ? "render" : "icon"}>
                {img ? (
                  <img
                    src={img.src}
                    alt=""
                    decoding="async"
                    data-v2-flip-source={w.identity.id}
                    data-v2-flip-zoom={w.identity.render ? FILM_ZOOM : "1"}
                  />
                ) : (
                  <UnknownGlyph kind="weapon" size={56} />
                )}
              </span>
              <span className={styles.filmName}>{t(w.identity.name)}</span>
              <span className={styles.filmUse}>{t("{v0}경기", { v0: w.usageMatches })}</span>
            </button>
          );
        })}
      </div>

      {model.utility.length > 0 ? (
        <div className={styles.utility} data-v2-enter>
          <Label lang="ko">{t('기타 장비')}</Label>
          <ul>
            {model.utility.map((w) => {
              const img = w.identity.icon ?? w.identity.render ?? w.identity.hud;
              return (
                <li key={w.identity.id} data-unknown={!w.identity.known}>
                  {img ? (
                    <img src={img.src} alt="" width={32} height={32} />
                  ) : (
                    <span className={styles.utilUnknown}>
                      <UnknownGlyph kind="weapon" size={30} />
                    </span>
                  )}
                  <span>{t(w.identity.name)}</span>
                  <em className="v2-num">{w.usageMatches}</em>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
