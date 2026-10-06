import { useTranslations as useIntlTranslations, type TranslationValues } from "next-intl";
import { messageKey } from "@/i18n/messageKey";

/** Translate source copy and shared display labels while preserving player-provided text. */
export function useTranslations() {
  const translate = useIntlTranslations();
  return (text: string, values?: TranslationValues): string => {
    const key = messageKey(text);
    return translate.has(key) ? translate(key, values) : text;
  };
}
