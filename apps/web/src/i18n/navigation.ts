import { createNavigation } from "next-intl/navigation";
import { createElement, forwardRef, type ComponentProps } from "react";
import { routing } from "@/i18n/routing";

const navigation = createNavigation(routing);
export const { usePathname, useRouter, redirect, getPathname } = navigation;

type LinkProps = ComponentProps<typeof navigation.Link>;

/** True for a player page link, which runs a server render and an identity lookup per prefetch. */
export function isPlayerHref(href: unknown): boolean {
  const path = typeof href === "string" ? href : (href as { pathname?: unknown } | null)?.pathname;
  return typeof path === "string" && /^(\/(en|ko))?\/players\//.test(path);
}

/**
 * Locale-aware Link. Player links are not prefetched by default: a ranking or history list would
 * otherwise prefetch dozens of players at once, each spending the visitor's per-IP identity-lookup
 * allowance (30/min) so that the page they actually open answers 429. An explicit `prefetch` still wins.
 */
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(props, ref) {
  const prefetch = props.prefetch ?? (isPlayerHref(props.href) ? false : undefined);
  return createElement(navigation.Link, { ...props, prefetch, ref } as LinkProps);
});

/** OAuth and email callbacks must carry the same locale as in-app navigation. */
export function localePath(href: string, locale: string): string {
  return getPathname({ href, locale: locale === "en" ? "en" : "ko" });
}
