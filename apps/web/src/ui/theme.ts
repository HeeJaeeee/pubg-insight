/**
 * PUBG Insight theme contract.
 *
 * Themes are attribute-driven (`data-theme="dark" | "light"` on <html>).
 * Dark is the designed default; light is an independently tuned theme, not an
 * inversion. System preference remains the signed-out/default behavior. For an
 * authenticated account, the server-resolved persisted mode is placed on <html>
 * before this fallback script runs so explicit light/dark preferences do not flash.
 */

export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = "dark";

export function isTheme(value: string | null | undefined): value is Theme {
  return value === "dark" || value === "light";
}

/**
 * Inline no-flash fallback: preserves a server-rendered explicit theme and,
 * when no explicit mode exists, applies the current system preference before paint.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=document.documentElement.dataset.theme;if(!t){var m=window.matchMedia("(prefers-color-scheme: light)");document.documentElement.dataset.theme=m&&m.matches?"light":"dark";}}catch(e){document.documentElement.dataset.theme="dark";}})();`;
