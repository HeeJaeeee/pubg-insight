"use client";

import { useQueries } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";

import {
  playerMasteryQueryOptions,
  playerQueryOptions,
  rankedSummaryQueryOptions,
  recentMatchesQueryOptions,
  seasonSummaryQueryOptions,
  weaponAnalyticsQueryOptions,
} from "@/api/product";
import { useLocale } from "next-intl";

import { ogImagePath, playerPath } from "@/v2/data/paths";
import { parseCompareTokens, type ComparePlayerData } from "@/v2/model/compare";
import { CompareScene } from "@/v2/scenes/compare/CompareScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { ShareActions } from "@/v2/shell/ShareActions";
import { V2Search } from "@/v2/shell/V2Search";
import { usePathname, useRouter } from "@/i18n/navigation";

function Compare() {
  const search = useSearchParams();
  const router = useRouter();
  const locale = useLocale();
  const pathname = usePathname();
  const targets = useMemo(() => parseCompareTokens(search.getAll("p")), [search]);

  const q = <T,>(make: (t: { platform: string; playerName: string }) => T) => targets.map(make);
  const players = useQueries({ queries: q((t) => playerQueryOptions(t.platform, t.playerName)) });
  const seasons = useQueries({ queries: q((t) => seasonSummaryQueryOptions(t.platform, t.playerName, "current")) });
  const ranked = useQueries({ queries: q((t) => rankedSummaryQueryOptions(t.platform, t.playerName, "current")) });
  const matches = useQueries({ queries: q((t) => recentMatchesQueryOptions(t.platform, t.playerName)) });
  const weapons = useQueries({ queries: q((t) => weaponAnalyticsQueryOptions(t.platform, t.playerName)) });
  const mastery = useQueries({ queries: q((t) => playerMasteryQueryOptions(t.platform, t.playerName)) });

  const data: ComparePlayerData[] = targets.map((t, i) => ({
    key: `${t.platform}:${t.playerName.toLowerCase()}`,
    platform: t.platform,
    playerName: players[i]?.data?.player_name ?? t.playerName,
    season: seasons[i]?.isError ? null : seasons[i]?.data,
    ranked: ranked[i]?.isError ? null : ranked[i]?.data,
    matches: matches[i]?.isError ? null : matches[i]?.data,
    weapons: weapons[i]?.isError ? null : weapons[i]?.data,
    mastery: mastery[i]?.isError ? null : mastery[i]?.data,
  }));

  const write = (next: { platform: string; playerName: string }[]) => {
    const params = new URLSearchParams();
    for (const t of next) params.append("p", `${t.platform}:${t.playerName}`);
    const s = params.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  return (
    <CompareScene
      players={data}
      loading={targets.map((_, i) => Boolean(players[i]?.isLoading || seasons[i]?.isLoading))}
      missing={targets.map((_, i) => Boolean(players[i]?.isError))}
      onAdd={(platform, playerName) => write(parseCompareTokens([...targets.map((t) => `${t.platform}:${t.playerName}`), `${platform}:${playerName}`]))}
      onRemove={(key) => write(targets.filter((t) => `${t.platform}:${t.playerName.toLowerCase()}` !== key))}
      playerHref={playerPath}
      actions={targets.length >= 2 ? <ShareActions imageHref={ogImagePath("compare", { p: targets.map((t) => `${t.platform}:${t.playerName}`), locale })} /> : undefined}
    />
  );
}

export default function V2ComparePage() {
  return (
    <>
      <SiteHeader homeHref="/" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <Suspense fallback={null}>
          <Compare />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
