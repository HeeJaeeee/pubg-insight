"use client";

import { useState } from "react";

import { LAB_NAV, LAB_SEARCH_ENTRIES, labPlayerHref, syntheticLeaderboard } from "@/v2/lab/labRoutes";
import { LeaderboardScene } from "@/v2/scenes/leaderboard/LeaderboardScene";
import { HeaderSearch } from "@/v2/shell/HeaderSearch";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

/** LAB ONLY — deterministic synthetic leaderboard (no captured leaderboard fixture exists yet). */
export default function LabLeaderboard() {
  const [shard, setShard] = useState("pc-as");
  return (
    <>
      <SiteHeader homeHref="/lab/home" nav={LAB_NAV} center={<HeaderSearch searchHref={labPlayerHref} entries={LAB_SEARCH_ENTRIES} />} />
      <main id="main-content">
        <LeaderboardScene
          data={syntheticLeaderboard(shard, "squad-fpp")}
          shard={shard}
          onChange={(n) => {
            if (n.shard) setShard(n.shard);
          }}
          playerHref={labPlayerHref}
        />
      </main>
      <SiteFooter />
    </>
  );
}
