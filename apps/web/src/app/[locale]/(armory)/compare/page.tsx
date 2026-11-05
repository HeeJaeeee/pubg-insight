import type { Metadata } from "next";
import { HydrationBoundary } from "@tanstack/react-query";
import { compareSnapshot } from "@/seo/server-data";

import { shareMetadata } from "@/og/metadata";
import { tr } from "@/og/shared";
import { ogImagePath } from "@/v2/data/paths";
import { parseCompareTokens } from "@/v2/model/compare";
import ComparePage from "./ComparePage";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Server shell: "A vs B" title and the comparison link preview; the page itself is the client ComparePage. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const p = (await searchParams).p;
  const targets = parseCompareTokens(typeof p === "string" ? [p] : (p ?? []));
  if (targets.length < 2) return { title: `${tr(locale === "en" ? "en" : "ko", "플레이어 비교")} | PUBG Insight` };
  const title = targets.map((t) => t.playerName).join(" vs ");
  return shareMetadata(locale, title, "플레이어 비교", ogImagePath("compare", { p: targets.map((t) => `${t.platform}:${t.playerName}`), locale }));
}

export default async function Page({ searchParams }: Props) {
  const p = (await searchParams).p;
  const targets = parseCompareTokens(typeof p === "string" ? [p] : (p ?? []));
  return <HydrationBoundary state={await compareSnapshot(targets)}><ComparePage /></HydrationBoundary>;
}
