"use client";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useSceneEntrance } from "@/motion/v2";
import { LOBBY_MAPS, mapSlug, resolveMap } from "@/v2/assets/registry";
import { mapPath } from "@/v2/data/paths";
import { Button, Label } from "@/v2/foundation/primitives";
import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import { HomePreview } from "@/v2/scenes/home/HomePreview";
import { HomeHub, type HomeHubProps } from "@/v2/scenes/home/HomeHub";
import styles from "@/v2/scenes/home/home.module.css";
import { useFlipReveal } from "@/v2/scenes/home/useFlipReveal";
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
  const searchRoot = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const historyList = useRef<HTMLUListElement>(null);
  const [platform, setPlatform] = useState<string>("steam");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [menu, setMenu] = useState({ height: 320, above: false });
  const shortcutRows = [shortcuts.filter((s) => s.kind === "default"), shortcuts.filter((s) => s.kind === "favorite").slice(0, 8)];
  const hasShortcuts = shortcutRows.some((row) => row.length > 0);
  const recent = shortcuts.filter((s) => s.kind === "recent").slice(0, 20);
  const expanded = historyOpen && recent.length > 0;

  useEffect(() => {
    if (!expanded) return;
    const position = () => {
      const rect = searchRoot.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const headerBottom = scope.current?.closest("[data-v2-root]")?.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const top = Math.max(viewportTop, headerBottom);
      const bottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const below = bottom - rect.bottom - 8;
      const above = rect.top - top - 8;
      const useAbove = below < 132 && above > below;
      setMenu({ height: Math.max(0, Math.min(320, useAbove ? above : below)), above: useAbove });
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
    };
  }, [expanded]);

  function historyKey(event: KeyboardEvent) {
    const links = Array.from(historyList.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "Escape") {
      event.preventDefault();
      input.current?.focus();
      setHistoryOpen(false);
    } else if (event.key === "ArrowDown" && expanded) {
      event.preventDefault();
      links[Math.min(index + 1, links.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && index >= 0) {
      event.preventDefault();
      if (index === 0) input.current?.focus();
      else links[index - 1]?.focus();
    }
  }

  // Blocks that arrive after sign-in / data (shortcuts, notice and patch strips) enter when they mount; the
  // pre-entrance CSS keeps `[data-v2-enter]` invisible until the hook has run for them.
  useFlipReveal(scope);
  useSceneEntrance(scope, shortcuts.length > 0, Boolean(notice?.item), Boolean(patchNote?.item));

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("닉네임을 입력하세요."));
      return;
    }
    setError(null);
    setHistoryOpen(false);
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

          <div ref={searchRoot} className={styles.searchRoot} onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHistoryOpen(false);
          }}>
          <form className={styles.search} onSubmit={submit} role="search" data-pubg-search aria-label={t('플레이어 검색')} data-v2-enter>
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
              ref={input}
              id="v2-home-name"
              className={styles.name}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setHistoryOpen(true);
              }}
              onFocus={() => setHistoryOpen(true)}
              onClick={() => setHistoryOpen(true)}
              onKeyDown={historyKey}
              placeholder={t('PUBG 닉네임')}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "v2-home-error" : undefined}
              aria-controls={expanded ? "v2-home-history" : undefined}
            />
            <Button type="submit" variant="primary" className={styles.submit}>
              {t('검색')}</Button>
          </form>
          {expanded ? (
            <ul ref={historyList} id="v2-home-history" className={styles.history} aria-label={t("최근 검색")} onKeyDown={historyKey}
              data-above={menu.above || undefined} style={{ maxHeight: menu.height }}>
              {recent.map((s) => (
                <li key={s.href}><Link href={s.href} onClick={() => setHistoryOpen(false)}>{s.label}</Link></li>
              ))}
            </ul>
          ) : null}
          </div>
          {error ? (
            <p id="v2-home-error" className={styles.error} role="alert">
              {t(error)}
            </p>
          ) : null}

          <div className={`v2-reveal ${styles.shortcutSlot}`} data-shown={hasShortcuts || undefined} aria-hidden={!hasShortcuts}>
            <div>
          {hasShortcuts ? (
            <div className={styles.shortcutRows}>
              {shortcutRows.map((row, i) =>
                row.length > 0 ? (
                  <ul key={i} className={styles.shortcuts} aria-label={i === 0 ? t("기본") : t("즐겨찾기")}>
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
