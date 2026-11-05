import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HydrationBoundary } from "@tanstack/react-query";
import { mapSnapshot } from "@/seo/server-data";

import { shareMetadata } from "@/og/metadata";
import { tr } from "@/og/shared";
import { mapKeyFromSlug, resolveMap } from "@/v2/assets/registry";
import { ogImagePath } from "@/v2/data/paths";
import MapPage from "./MapPage";

type Props = { params: Promise<{ locale: string; map: string }> };

/** Server shell: map title and the landing-distribution link preview; the page itself is the client MapPage. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, map } = await params;
  const slug = decodeURIComponent(map);
  const key = mapKeyFromSlug(slug);
  if (!key) notFound();
  const name = tr(locale === "en" ? "en" : "ko", resolveMap(key).nameKo);
  return shareMetadata(locale, name, "착지/사망 및 무기 통계", ogImagePath("map", { map: slug, layer: "landings", locale }));
}

export default async function Page({ params }: Props) {
  const key = mapKeyFromSlug(decodeURIComponent((await params).map));
  if (!key) notFound();
  return <HydrationBoundary state={await mapSnapshot(key)}><MapPage /></HydrationBoundary>;
}
