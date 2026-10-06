import { createNavigation } from "next-intl/navigation";
import { routing } from "@/i18n/routing";

export const { Link, usePathname, useRouter, redirect, getPathname } = createNavigation(routing);

/** OAuth and email callbacks must carry the same locale as in-app navigation. */
export function localePath(href: string, locale: string): string {
  return getPathname({ href, locale: locale === "en" ? "en" : "ko" });
}
