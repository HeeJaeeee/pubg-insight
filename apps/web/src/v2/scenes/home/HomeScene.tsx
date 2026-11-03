"use client";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { useRef, useState, type FormEvent } from "react";
import { useSceneEntrance } from "@/motion/v2";
import { LOBBY_MAPS, mapSlug, resolveMap } from "@/v2/assets/registry";
import { mapPath } from "@/v2/data/paths";
import { Button, Label } from "@/v2/foundation/primitives";
import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import { HomePreview } from "@/v2/scenes/home/HomePreview";
import { HomeHub, type HomeHubProps } from "@/v2/scenes/home/HomeHub";
import styles from "@/v2/scenes/home/home.module.css";
import type { Notice } from "@/api/notices";
import { NoticeStrip } from "@/v2/scenes/notices/NoticesScene";
import type { PatchNote } from "@/api/patchNotes";
import { PatchNoteStrip, WeaponPatchAlertStrip, type WeaponPatchAlert } from "@/v2/scenes/patchnotes/PatchNotesScene";
import { useRouter } from "@/i18n/navigation";

export interface HomeShortcut {
  label: string;
  href: string;
  kind: "default" | "favorite" | "recent";
}

export interface HomeSceneProps extends HomeHubProps {
  /** Builds the destination for a submitted search. */
  searchHref: (platform: string, playerName: string) => string;
  shortcuts?: HomeShortcut[];
  /** Latest published notice (pinned first); shown as a one-line strip. */
  notice?: { item: Notice | null | undefined; href: string };
  /** Latest published patch note; shown as a one-line strip. */
  patchNote?: { item: PatchNote | null | undefined; href: string };
  /** Member-only: the member's most used weapons that a recent patch changed. */
  weaponAlerts?: { items: readonly WeaponPatchAlert[]; href: (newsId: string) => string };
  /** Collected matches per lobby map key (tile caption); a missing map just shows no count. */
  mapMatches?: Readonly<Record<string, number>>;
}

const SHORTCUT_LABEL: Record<HomeShortcut["kind"], string> = {
  default: "기본",
  favorite: "즐겨찾기",
  recent: "최근",
};

export function HomeScene({ searchHref, shortcuts = [], leaderboard, compareHref, notice, patchNote, weaponAlerts, mapMatches }: HomeSceneProps) {
    const t = useTranslations();
  const router = useRouter();
  const scope = useRef<HTMLDivElement>(null);
  const [platform, setPlatform] = useState<string>("steam");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Blocks that arrive after sign-in / data (shortcuts, notice and patch strips) enter when they mount; the
  // pre-entrance CSS keeps `[data-v2-enter]` invisible until the hook has run for them.
  useSceneEntrance(scope, shortcuts.length > 0, Boolean(notice?.item), Boolean(patchNote?.item));

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("닉네임을 입력하세요."));
      return;
    }
    setError(null);
    router.push(searchHref(platform, trimmed));
  }

  return (
    <div ref={scope} className={styles.scene}>
      <div className="v2-reveal" data-shown={Boolean(notice?.item) || undefined} aria-hidden={!notice?.item}>
        <div>{notice ? <NoticeStrip notice={notice.item} href={notice.href} /> : null}</div>
      </div>
      <section className={styles.lobby} aria-labelledby="v2-home-title">
        <div className={styles.copy}>
          <h1 id="v2-home-title" className={styles.title} data-v2-enter>
            PUBG <span>INSIGHT</span>
          </h1>

          <form className={styles.search} onSubmit={submit} role="search" aria-label={t('플레이어 검색')} data-v2-enter>
            <span className="v2-sr-only" id="v2-home-platform-label">
              {t('플랫폼')}</span>
            <PlatformSelect
              id="v2-home-platform"
              labelId="v2-home-platform-label"
              className={styles.platform}
              value={platform}
              onChange={setPlatform}
            />
            <label className="v2-sr-only" htmlFor="v2-home-name">
              {t('PUBG 닉네임')}</label>
            <input
              id="v2-home-name"
              className={styles.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('PUBG 닉네임')}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "v2-home-error" : undefined}
            />
            <Button type="submit" variant="primary" className={styles.submit}>
              {t('검색')}</Button>
          </form>
          {error ? (
            <p id="v2-home-error" className={styles.error} role="alert">
              {t(error)}
            </p>
          ) : null}

          <div className={`v2-reveal ${styles.shortcutSlot}`} data-shown={shortcuts.length > 0 || undefined} aria-hidden={shortcuts.length === 0}>
            <div>
          {shortcuts.length > 0 ? (
            <div className={styles.shortcutRows}>
              {/* default + favorites first; recent searches always start on their own line below */}
              {[shortcuts.filter((s) => s.kind !== "recent").slice(0, 8), shortcuts.filter((s) => s.kind === "recent").slice(0, 5)].map((row, i) =>
                row.length > 0 ? (
                  <ul key={i} className={styles.shortcuts} aria-label={i === 0 ? t("빠른 이동") : t("최근 검색")}>
                    {row.map((s) => (
                      <li key={`${s.kind}-${s.href}`}>
                        <Link href={s.href}>
                          <span className={styles.shortcutKind}>{t(SHORTCUT_LABEL[s.kind])}</span>
                          {t(s.label)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null,
              )}
            </div>
          ) : null}
            </div>
          </div>
        </div>

        <div className={styles.subject} data-v2-enter>
          <HomePreview />
        </div>
      </section>

      <section className={styles.maps} aria-label={t('전장')} data-v2-enter>
        <ul className={styles.mapStrip}>
          {LOBBY_MAPS.map((key) => {
            const map = resolveMap(key);
            // lobby key art first, then the official in-game scene — never the flat minimap
            const image = map.selection ?? map.theme;
            if (!image) return null;
            const slug = mapSlug(key);
            const count = mapMatches?.[key];
            const tile = (
              <>
                <img src={image.src} alt="" loading="lazy" decoding="async" width={image.width ?? undefined} height={image.height ?? undefined} />
                <span className={styles.mapName}>{t(map.name)}</span>
                {count ? <span className={`${styles.mapCount} v2-num`}>{t("{v0}경기", { v0: count })}</span> : null}
              </>
            );
            return (
              <li key={key}>
                {slug ? (
                  <Link href={mapPath(slug)} className={styles.mapTile} data-v2-dark="" aria-label={t("{v0} 지도 보기", { v0: t(map.nameKo) })}>
                    {tile}
                  </Link>
                ) : (
                  <div className={styles.mapTile} data-v2-dark="">{tile}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="v2-reveal" data-shown={Boolean(weaponAlerts?.items.length) || undefined} aria-hidden={!weaponAlerts?.items.length}>
        <div>{weaponAlerts?.items.length ? <WeaponPatchAlertStrip alerts={weaponAlerts.items} href={weaponAlerts.href} /> : null}</div>
      </div>

      <div className="v2-reveal" data-shown={Boolean(patchNote?.item) || undefined} aria-hidden={!patchNote?.item}>
        <div>{patchNote ? <PatchNoteStrip note={patchNote.item} href={patchNote.href} /> : null}</div>
      </div>
      <HomeHub leaderboard={leaderboard} compareHref={compareHref} />
    </div>
  );
}
