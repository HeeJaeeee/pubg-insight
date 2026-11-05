import { HydrationBoundary } from "@tanstack/react-query";
import { publicSnapshot } from "@/seo/server-data";
import LeaderboardsPage from "./LeaderboardsPage";
import { canonicalSearchParams } from "@/seo";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const search = await searchParams;
  const query = new URLSearchParams(typeof search.shard === "string" ? { shard: search.shard } : {});
  const shard = canonicalSearchParams("/leaderboards", query).get("shard") ?? "pc-as";
  return <HydrationBoundary state={await publicSnapshot("leaderboards", shard)}><LeaderboardsPage /></HydrationBoundary>;
}
