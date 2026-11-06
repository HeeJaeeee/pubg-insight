"use client";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "@/i18n/useTranslations";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { PlatformSelect } from "@/v2/shell/PlatformSelect";
import { platformOption } from "@/v2/shell/platforms";
import styles from "@/v2/shell/headerSearch.module.css";
import { useRouter } from "@/i18n/navigation";

export interface SearchSuggestion {
  label: string;
  hint: string;
  href: string;
}

export interface HeaderSearchProps {
  searchHref: (platform: string, playerName: string) => string;
  /** Favorites / recent searches offered while the field is focused. */
  entries?: SearchSuggestion[];
  defaultPlatform?: string;
}

/**
 * Inline header search (platform + nickname) so a player page can jump to another player
 * without going back to the home screen. Ctrl/⌘+K focuses the nickname field.
 */
export function HeaderSearch({ searchHref, entries = [], defaultPlatform = "steam" }: HeaderSearchProps) {
    const t = useTranslations();
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // unsupported/retired platforms (e.g. a stadia URL) fall back to Steam
  const [platform, setPlatform] = useState<string>(() => platformOption(defaultPlatform).value);
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const id = useId();

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const query = name.trim().toLowerCase();
  const suggestions = entries.filter((e) => !query || e.label.toLowerCase().includes(query)).slice(0, 6);
  const expanded = open && suggestions.length > 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(true);
      input.current?.focus();
      return;
    }
    setError(false);
    setOpen(false);
    setName("");
    input.current?.blur();
    router.push(searchHref(platform, trimmed));
  }

  const links = () => Array.from(list.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);

  function onInputKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && expanded) {
      e.preventDefault();
      links()[0]?.focus();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  function onListKey(e: KeyboardEvent<HTMLUListElement>) {
    const all = links();
    const i = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      all[Math.min(all.length - 1, i + 1)]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (i <= 0) input.current?.focus();
      else all[i - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      input.current?.focus();
    }
  }

  return (
    <div
      ref={root}
      className={styles.root}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <form className={styles.form} onSubmit={submit} role="search" data-pubg-search aria-label={t('플레이어 검색')} data-invalid={error || undefined}>
        <span className="v2-sr-only" id={`${id}-platform-label`}>
          {t('플랫폼')}</span>
        <PlatformSelect id={`${id}-platform`} labelId={`${id}-platform-label`} value={platform} onChange={setPlatform} className={styles.platform} />
        <label className="v2-sr-only" htmlFor={`${id}-name`}>
          {t('PUBG 닉네임')}</label>
        <input
          ref={input}
          id={`${id}-name`}
          className={styles.input}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(false);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onInputKey}
          placeholder={t('닉네임 검색')}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-invalid={error || undefined}
          aria-expanded={expanded}
          aria-controls={expanded ? `${id}-list` : undefined}
          aria-describedby={`${id}-hint`}
        />
        <kbd className={styles.kbd} aria-hidden="true">
          Ctrl K
        </kbd>
        <span id={`${id}-hint`} className="v2-sr-only">
          {error ? t("닉네임을 입력하세요.") : t("Ctrl+K로 검색 창으로 이동합니다.")}
        </span>
        <button type="submit" className={styles.submit}>
          {t('검색')}</button>
      </form>
      {expanded ? (
        <ul ref={list} id={`${id}-list`} className={styles.list} aria-label={t('즐겨찾기·최근 검색')} onKeyDown={onListKey}>
          {suggestions.map((s) => (
            <li key={s.href}>
              <Link href={s.href} onClick={() => setOpen(false)}>
                <span>{t(s.label)}</span>
                <small>{s.hint}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
