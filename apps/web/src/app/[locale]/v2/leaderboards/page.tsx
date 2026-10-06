"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { leaderboardQueryOptions } from "@/api/product";
import { playerPath } from "@/v2/data/paths";
import { LEADERBOARD_MODE, LEADERBOARD_REGIONS, LeaderboardScene } from "@/v2/scenes/leaderboard/LeaderboardScene";
import { AccountLinks } from "@/v2/shell/AccountLinks";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";
import { V2Search } from "@/v2/shell/V2Search";
import { usePathname, useRouter } from "@/i18n/navigation";

const SHARDS = new Set(LEADERBOARD_REGIONS.flatMap((g) => g.shards.map((s) => s.shard)));

function Leaderboards() {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const shard = SHARDS.has(search.get("shard") ?? "") ? search.get("shard")! : "pc-as";
  // PUBG serves one ranked board for every mode, so a legacy ?mode= value is ignored.
  const board = useQuery(leaderboardQueryOptions(shard, LEADERBOARD_MODE));

  return (
    <LeaderboardScene
      data={board.isError ? null : board.data}
      shard={shard}
      onChange={(next) => {
        const q = new URLSearchParams(search.toString());
        if (next.shard) q.set("shard", next.shard);
        q.delete("mode");
        router.replace(`${pathname}?${q.toString()}`, { scroll: false });
      }}
      playerHref={playerPath}
    />
  );
}

export default function V2LeaderboardsPage() {
    const t = useTranslations();
  return (
    <>
      <SiteHeader homeHref="/v2" center={<V2Search />} utility={<AccountLinks />} />
      <main id="main-content">
        <Suspense fallback={<p style={{ padding: "96px var(--v2-gutter)", margin: 0, color: "var(--v2-ink-3)" }}>{t('리더보드를 불러오는 중…')}</p>}>
          <Leaderboards />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
