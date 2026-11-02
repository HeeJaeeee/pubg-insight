import type { Metadata } from "next";

import { shareMetadata } from "@/og/metadata";
import { ogImagePath } from "@/v2/data/paths";
import MatchPage from "./MatchPage";

type Props = { params: Promise<{ locale: string; platform: string; playerName: string; matchId: string }> };

/** Server shell: the whole-match link preview (placement over the map); the page itself is the client MatchPage. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, platform, playerName, matchId } = await params;
  const name = decodeURIComponent(playerName);
  const image = ogImagePath("match", { platform, name, match: decodeURIComponent(matchId), locale });
  return shareMetadata(locale, name, "2D 리플레이", image);
}

export default function Page() {
  return <MatchPage />;
}
