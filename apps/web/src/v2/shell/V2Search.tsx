"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useQuery } from "@tanstack/react-query";

import { favoritesQueryOptions, historyQueryOptions } from "@/api/account";
import { useAuthSession } from "@/api/authQuery";
import { playerPath } from "@/v2/data/paths";
import { HeaderSearch, type SearchSuggestion } from "@/v2/shell/HeaderSearch";

/** Header search wired to real account shortcuts (favorites, recent searches). */
export function V2Search({ platform }: { platform?: string }) {
    const t = useTranslations();
  const session = useAuthSession();
  const signedIn = Boolean(session.data?.session);
  const favorites = useQuery(favoritesQueryOptions({ enabled: signedIn }));
  const history = useQuery(historyQueryOptions({ enabled: signedIn }));
  const entries: SearchSuggestion[] = [];
  for (const f of favorites.data?.items ?? []) {
    if (f.player_name) entries.push({ label: f.player_name, hint: t("즐겨찾기"), href: playerPath(f.platform, f.player_name) });
  }
  for (const h of history.data?.items ?? []) {
    if (h.player_name && !entries.some((e) => e.label === h.player_name)) {
      entries.push({ label: h.player_name, hint: t("최근 검색"), href: playerPath(h.platform, h.player_name) });
    }
  }
  return <HeaderSearch searchHref={playerPath} entries={entries} defaultPlatform={platform} />;
}
