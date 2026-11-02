import type { Metadata } from "next";

import { shareMetadata } from "@/og/metadata";
import { ogImagePath } from "@/v2/data/paths";
import PlayerPage from "./PlayerPage";

type Props = {
  params: Promise<{ locale: string; platform: string; playerName: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Server shell: per-player title and the loadout link preview; the page itself is the client PlayerPage. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, platform, playerName } = await params;
  const weapon = (await searchParams).weapon;
  const name = decodeURIComponent(playerName);
  const image = ogImagePath("parts", { platform, name, weapon: typeof weapon === "string" ? weapon : null, locale });
  return shareMetadata(locale, name, "무기·파츠 분석, 맵 착지/사망 분포, 2D 리플레이", image);
}

export default function Page() {
  return <PlayerPage />;
}
