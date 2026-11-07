"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { useQuery } from "@tanstack/react-query";

import { historyQueryOptions } from "@/api/account";
import { useAuthSession } from "@/api/authQuery";
import { buttonClassName } from "@/v2/foundation/primitives";
import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import { platformOption } from "@/v2/shell/platforms";
import styles from "@/v2/shell/compareLauncher.module.css";
import { useRouter } from "@/i18n/navigation";

export interface CompareTargetRef {
  platform: string;
  playerName: string;
}

export interface CompareLauncherProps {
  /** The player whose page this is (always the first compare column). */
  self: CompareTargetRef;
  compareHref: (targets: CompareTargetRef[]) => string;
}

/** Player-page "비교하기": opens an inline opponent field; empty submit opens the compare page with just this player. */
export function CompareLauncher({ self, compareHref }: CompareLauncherProps) {
    const t = useTranslations();
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<string>(() => platformOption(self.platform).value);
  const [name, setName] = useState("");
  const [showRecent, setShowRecent] = useState(false);
  const session = useAuthSession();
  const history = useQuery(historyQueryOptions({ enabled: Boolean(session.data?.session) }));
  const query = name.trim().toLowerCase();
  const recent = (history.data?.items ?? [])
    .filter((h) => h.player_name && h.player_name.toLowerCase() !== self.playerName.toLowerCase() && (!query || h.player_name.toLowerCase().includes(query)))
    .slice(0, 6);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const other = name.trim();
    router.push(compareHref(other ? [self, { platform, playerName: other }] : [self]));
  }

  return (
    <div className={styles.root}>
      <button
        ref={toggle}
        type="button"
        className={buttonClassName()}
        data-variant="ghost"
        aria-expanded={open}
        aria-controls={`${id}-form`}
        onClick={() => setOpen((v) => !v)}
      >
        {t("비교하기")}</button>
      {open ? (
        <form
          id={`${id}-form`}
          className={styles.form}
          onSubmit={submit}
          aria-label={t("{v0}와(과) 비교", { v0: self.playerName })}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setShowRecent(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !e.defaultPrevented) {
              setOpen(false);
              toggle.current?.focus();
            }
          }}
        >
          <span className="v2-sr-only" id={`${id}-platform-label`}>
            {t("상대 플랫폼")}</span>
          <PlatformSelect id={`${id}-platform`} labelId={`${id}-platform-label`} value={platform} onChange={setPlatform} className={styles.platform} />
          <label className="v2-sr-only" htmlFor={`${id}-name`}>
            {t('비교할 닉네임')}</label>
          <input
            ref={input}
            id={`${id}-name`}
            className={styles.input}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setShowRecent(true);
            }}
            onFocus={() => setShowRecent(true)}
            placeholder={t('비교할 닉네임')}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className={styles.submit}>
            {t("비교")}</button>
          {showRecent && recent.length > 0 ? (
            <ul className={styles.recent} aria-label={t("최근 검색")}>
              {recent.map((h) => (
                <li key={`${h.platform}:${h.player_name}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setName(h.player_name!);
                      setPlatform(platformOption(h.platform).value);
                      setShowRecent(false);
                      input.current?.focus();
                    }}
                  >
                    {h.player_name}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
