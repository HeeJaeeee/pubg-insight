import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HydrationBoundary } from "@tanstack/react-query";
import { lookupPlayer, playerSnapshot } from "@/seo/server-data";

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
  if ((await lookupPlayer(platform, name)).missing) notFound();
  const image = ogImagePath("parts", { platform, name, weapon: typeof weapon === "string" ? weapon : null, locale });
  const detail = (await searchParams).view === "detail";
  const title = detail ? `${name} - ${locale === "en" ? "Detailed Statistics" : "세부 통계"}` : name;
  return shareMetadata(locale, title, "무기·파츠 분석, 맵 착지/사망 분포, 2D 리플레이", image);
}

export default async function Page({ params, searchParams }: Props) {
  const { platform, playerName } = await params;
  const name = decodeURIComponent(playerName);
  const search = await searchParams;
  // identity check and snapshot run together (the snapshot reuses the same request-cached lookup)
  const [identity, state] = await Promise.all([
    lookupPlayer(platform, name),
    playerSnapshot(platform, name, typeof search.weapon === "string" ? search.weapon : null, search.view === "detail"),
  ]);
  if (identity.missing) notFound();
  return <HydrationBoundary state={state}><PlayerPage /></HydrationBoundary>;
}
