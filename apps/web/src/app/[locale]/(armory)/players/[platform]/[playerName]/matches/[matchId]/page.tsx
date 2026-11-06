import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HydrationBoundary } from "@tanstack/react-query";
import { lookupPlayer, lookupMatch, matchSnapshot } from "@/seo/server-data";

import { shareMetadata } from "@/og/metadata";
import { ogImagePath } from "@/v2/data/paths";
import MatchPage from "./MatchPage";

type Props = { params: Promise<{ locale: string; platform: string; playerName: string; matchId: string }> };

/** Server shell: the whole-match link preview (placement over the map); the page itself is the client MatchPage. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, platform, playerName, matchId } = await params;
  const name = decodeURIComponent(playerName);
  const [player, match] = await Promise.all([lookupPlayer(platform, name), lookupMatch(platform, matchId)]);
  if (player.missing || (player.status !== 428 && match.missing)) notFound();
  const image = ogImagePath("match", { platform, name, match: decodeURIComponent(matchId), locale });
  return shareMetadata(locale, `${name} - ${locale === "en" ? "Match" : "경기"} ${matchId}`, "2D 리플레이", image);
}

export default async function Page({ params }: Props) {
  const { platform, playerName, matchId } = await params;
  const name = decodeURIComponent(playerName);
  const [player, match] = await Promise.all([lookupPlayer(platform, name), lookupMatch(platform, matchId)]);
  if (player.missing || (player.status !== 428 && match.missing)) notFound();
  const state = await matchSnapshot(platform, name, matchId);
  return <HydrationBoundary state={state}><MatchPage /></HydrationBoundary>;
}
