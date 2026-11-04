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
  analyticsInFlight,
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

  const patient = { retry: 4, retryDelay: (n: number) => 3000 * (n + 1) } as const;
  const q = <T,>(make: (t: { platform: string; playerName: string }, i: number) => T) => targets.map(make);
  const players = useQueries({ queries: q((t) => playerQueryOptions(t.platform, t.playerName)) });
  // matches/weapons/mastery only read stored players (404 until the identity lookup lands, and a
  // failed query is never retried), so a newly added player must resolve first.
  const resolved = (i: number) => Boolean(players[i]?.isSuccess);
  const seasons = useQueries({ queries: q((t) => seasonSummaryQueryOptions(t.platform, t.playerName, "current")) });
  const ranked = useQueries({ queries: q((t) => rankedSummaryQueryOptions(t.platform, t.playerName, "current")) });
  const matches = useQueries({ queries: q((t, i) => ({ ...recentMatchesQueryOptions(t.platform, t.playerName), ...patient, enabled: resolved(i) })) });
  const weapons = useQueries({ queries: q((t, i) => ({ ...weaponAnalyticsQueryOptions(t.platform, t.playerName), ...patient, enabled: resolved(i) })) });
  const mastery = useQueries({ queries: q((t, i) => ({ ...playerMasteryQueryOptions(t.platform, t.playerName), ...patient, enabled: resolved(i) })) });

  const data: ComparePlayerData[] = targets.map((t, i) => ({
    key: `${t.platform}:${t.playerName.toLowerCase()}`,
    platform: t.platform,
    playerName: players[i]?.data?.player_name ?? t.playerName,
    season: seasons[i]?.data ?? null,
    ranked: ranked[i]?.data ?? null,
    matches: matches[i]?.data ?? null,
    weapons: weapons[i]?.data ?? null,
    mastery: mastery[i]?.data ?? null,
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
      weaponsPending={targets.map((_, i) => Boolean(weapons[i]?.isPending || (weapons[i]?.data && analyticsInFlight(weapons[i]?.data))))}
      missing={targets.map((_, i) => Boolean(players[i]?.isError && isUnknownPlayer(players[i]?.error)))}
      rankFailed={targets.map((_, i) => Boolean(ranked[i]?.isError && !ranked[i]?.data))}
      failed={targets.map((_, i) => Boolean(players[i]?.isError && !isUnknownPlayer(players[i]?.error)))}
      onAdd={(platform, playerName) => write(parseCompareTokens([...targets.map((t) => `${t.platform}:${t.playerName}`), `${platform}:${playerName}`]))}
      onRemove={(key) => write(targets.filter((t) => `${t.platform}:${t.playerName.toLowerCase()}` !== key))}
      playerHref={playerPath}
      actions={targets.length >= 2 ? <ShareActions imageHref={ogImagePath("compare", { p: targets.map((t) => `${t.platform}:${t.playerName}`), locale })} /> : undefined}
    />
  );
}

/** Only a definite "no such player" answer counts as missing; service trouble must not look like one. */
function isUnknownPlayer(error: unknown): boolean {
  const e = error as { status?: number; detail?: { code?: string } } | null;
  return e?.status === 404 || e?.detail?.code === "PLAYER_NOT_FOUND" || e?.detail?.code === "PLAYER_PRIVACY_PROTECTED";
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
