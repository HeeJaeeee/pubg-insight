"use client";
import { useEffect, useState } from "react";

import { useTranslations } from "@/i18n/useTranslations";
import { THEME_STORAGE_KEY, applyTheme, readPref, type ThemePref } from "@/v2/foundation/theme";
import styles from "@/v2/shell/shell.module.css";

const NEXT: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<ThemePref, string> = { system: "시스템 테마", light: "라이트 테마", dark: "다크 테마" };

/** Cycles system → light → dark. Preference is per browser (localStorage). */
export function ThemeToggle() {
  const t = useTranslations();
  const [pref, setPref] = useState<ThemePref>("system");
  useEffect(() => {
    setPref(readPref());
    applyTheme(readPref()); // also syncs the theme-color meta in case the init script ran before it existed
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    const onChange = () => readPref() === "system" && applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const choose = () => {
    const next = NEXT[pref];
    try {
      if (next === "system") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* storage blocked: applies for this page only */
    }
    setPref(next);
    applyTheme(next);
  };
  return (
    <button type="button" className={styles.themeToggle} onClick={choose} aria-label={`${t("테마")}: ${t(LABEL[pref])}`} title={t(LABEL[pref])}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {pref === "light" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : pref === "dark" ? (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        ) : (
          <>
            <rect x="3" y="4" width="18" height="12" rx="2" />
            <path d="M8 20h8M12 16v4" />
          </>
        )}
      </svg>
    </button>
  );
}
