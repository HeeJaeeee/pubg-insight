/**
 * v2 colour theme. The preference ("system" | "light" | "dark") lives in localStorage; the inline script resolves it
 * before first paint into <html data-v2-theme="light|dark"> so CSS only ever keys on that attribute.
 */
export type ThemePref = "system" | "light" | "dark";
export const THEME_STORAGE_KEY = "v2-theme";
export const THEME_COLOR = { dark: "#0b0e10", light: "#ffffff" } as const;

export function resolveTheme(pref: ThemePref, systemLight: boolean): "light" | "dark" {
  return pref === "light" || (pref === "system" && systemLight) ? "light" : "dark";
}

export function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "system" ? v : "dark"; // unset = dark (brand default); "system" is an explicit choice
  } catch {
    return "dark";
  }
}

/** Applies the preference to <html> and the browser chrome colour; also keeps "system" in sync with the OS. */
export function applyTheme(pref: ThemePref): void {
  const light = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches;
  const theme = resolveTheme(pref, light);
  document.documentElement.dataset.v2Theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
}

export const THEME_INIT_SCRIPT_V2 = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var l=p==="light"||(p==="system"&&window.matchMedia("(prefers-color-scheme: light)").matches);var t=l?"light":"dark";document.documentElement.dataset.v2Theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="light"?"${THEME_COLOR.light}":"${THEME_COLOR.dark}");}catch(e){document.documentElement.dataset.v2Theme="dark";}})();`;
