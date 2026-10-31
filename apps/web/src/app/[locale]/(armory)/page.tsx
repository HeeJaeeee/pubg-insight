"use client";

import { useQuery } from "@tanstack/react-query";

import { favoritesQueryOptions, historyQueryOptions, preferencesQueryOptions } from "@/api/account";
import { useAuthSession } from "@/api/authQuery";
import { noticesQueryOptions } from "@/api/notices";
import { patchNotesQueryOptions } from "@/api/patchNotes";
import { mapListQueryOptions } from "@/api/maps";
import { leaderboardQueryOptions } from "@/api/product";
import { SITE_ORIGIN } from "@/seo";
import { comparePath, leaderboardPath, playerPath, V2_ROUTES } from "@/v2/data/paths";
import { HomeScene, type HomeShortcut } from "@/v2/scenes/home/HomeScene";
import { LEADERBOARD_MODE } from "@/v2/scenes/leaderboard/LeaderboardScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

export default function V2HomePage() {
  const session = useAuthSession();
  const signedIn = Boolean(session.data?.session);
  const preferences = useQuery(preferencesQueryOptions({ enabled: signedIn }));
  const favorites = useQuery(favoritesQueryOptions({ enabled: signedIn }));
  const history = useQuery(historyQueryOptions({ enabled: signedIn }));
  // home leaderboard preview: PC Asia ranked board (PUBG serves one board for every mode)
  const shard = "pc-as";
  const board = useQuery(leaderboardQueryOptions(shard, LEADERBOARD_MODE));
  const notices = useQuery(noticesQueryOptions());
  const latest = notices.data?.items?.[0] ?? null;
  const patches = useQuery(patchNotesQueryOptions());
  const latestPatch = patches.data?.items?.[0] ?? null;
  const maps = useQuery(mapListQueryOptions());
  const mapMatches = Object.fromEntries((maps.data?.items ?? []).map((m) => [m.map_name, m.matches]));

  const shortcuts: HomeShortcut[] = [];
  const def = preferences.data?.default_player;
  if (def?.player_name) shortcuts.push({ kind: "default", label: def.player_name, href: playerPath(def.platform, def.player_name) });
  for (const f of favorites.data?.items ?? []) {
    if (f.player_name) shortcuts.push({ kind: "favorite", label: f.player_name, href: playerPath(f.platform, f.player_name) });
  }
  for (const h of history.data?.items ?? []) {
    if (h.player_name && !shortcuts.some((s) => s.label === h.player_name)) {
      shortcuts.push({ kind: "recent", label: h.player_name, href: playerPath(h.platform, h.player_name) });
    }
  }

  return (
    <>
      {/* Google site name: WebSite data on the home page (server-rendered HTML) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "PUBG Insight",
            alternateName: ["PUBGInsight"],
            url: `${SITE_ORIGIN}/`,
          }),
        }}
      />
      <SiteHeader homeHref="/" utility={<AccountLinks />} />
      <main id="main-content">
        <HomeScene
          searchHref={playerPath}
          shortcuts={shortcuts}
          leaderboard={{
            data: board.isError ? null : board.data,
            shard,
            href: leaderboardPath(shard),
            playerHref: playerPath,
          }}
          compareHref={comparePath}
          mapMatches={mapMatches}
          notice={{ item: latest, href: latest ? `${V2_ROUTES.notices}?id=${encodeURIComponent(latest.notice_id)}` : V2_ROUTES.notices }}
          patchNote={{ item: latestPatch, href: latestPatch ? `${V2_ROUTES.patchNotes}?id=${encodeURIComponent(latestPatch.news_id)}` : V2_ROUTES.patchNotes }}
        />
      </main>
      <SiteFooter />
    </>
  );
}
