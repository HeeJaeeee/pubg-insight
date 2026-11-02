/**
 * Link-preview pieces the page shells need (size, locale, copy, input checks) without loading the
 * image renderer (next/og, fonts) into every page render.
 */
import { createTranslator } from "next-intl";

import { messageKey } from "@/i18n/messageKey";
import en from "@/messages/en.json";
import ko from "@/messages/ko.json";

export const OG_SIZE = { width: 1200, height: 630 } as const;
export type OgLocale = "ko" | "en";

export function ogLocale(value: string | null): OgLocale {
  return value === "en" ? "en" : "ko";
}

const PLATFORMS = new Set(["steam", "kakao", "psn", "xbox"]);
export function ogPlatform(value: string | null): string | null {
  return value && PLATFORMS.has(value) ? value : null;
}

/** PUBG nicknames are ASCII letters, digits, "-" and "_"; anything else is not rendered or looked up. */
export function ogPlayerName(value: string | null): string | null {
  return value && /^[A-Za-z0-9_-]{1,40}$/.test(value) ? value : null;
}

/** Telemetry item ids (Item_Weapon_HK416_C). */
export function ogItemId(value: string | null): string | null {
  return value && /^[A-Za-z0-9_]{1,80}$/.test(value) ? value : null;
}

const translators = {
  ko: createTranslator({ locale: "ko", messages: ko as Record<string, string> }),
  en: createTranslator({ locale: "en", messages: en as Record<string, string> }),
};

/** Translate the Korean source copy through the shared messages (same keys and ICU rules as the UI). */
export function tr(locale: OgLocale, text: string, values?: Record<string, string | number>): string {
  const t = translators[locale];
  const key = messageKey(text);
  return t.has(key) ? t(key, values) : values ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? "")) : text;
}
