"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { LAB_FIXTURES } from "@/v2/lab/fixtures";
import { LAB_NAV, LAB_SEARCH_ENTRIES, labFixtureFor, labPlayerHref } from "@/v2/lab/labRoutes";
import { syntheticMastery } from "@/v2/lab/syntheticCombat";
import { parseCompareTokens, type ComparePlayerData } from "@/v2/model/compare";
import { CompareScene } from "@/v2/scenes/compare/CompareScene";
import { HeaderSearch } from "@/v2/shell/HeaderSearch";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

/** LAB ONLY — compare the captured fixtures (real responses) side by side. `?p=` picks fixtures by name. */
function LabCompareBody() {
  const params = useSearchParams();
  const all: ComparePlayerData[] = Object.entries(LAB_FIXTURES).map(([key, b]) => ({
    key,
    platform: b.player.platform,
    playerName: b.player.player_name,
    season: b.season,
    ranked: b.ranked,
    matches: b.matches,
    weapons: b.weapons,
    mastery: syntheticMastery(b.weapons?.weapons ?? [], b.player.account_id ?? "", b.player.player_name),
  }));
  const requested = [...new Set(parseCompareTokens(params.getAll("p")).map((t) => labFixtureFor(t.playerName)))];
  const [keys, setKeys] = useState(requested.length > 0 ? requested : all.map((p) => p.key));
  const players = keys.map((k) => all.find((p) => p.key === k)).filter((p): p is ComparePlayerData => Boolean(p));
  return (
    <CompareScene
      players={players}
      loading={players.map(() => false)}
      missing={players.map(() => false)}
      onAdd={(_, name) => {
        const key = labFixtureFor(name);
        setKeys((ks) => (ks.includes(key) ? ks : [...ks, key]));
      }}
      onRemove={(k) => setKeys((ks) => ks.filter((x) => x !== k))}
      playerHref={labPlayerHref}
    />
  );
}

export default function LabCompare() {
  return (
    <>
      <SiteHeader homeHref="/lab/home" nav={LAB_NAV} center={<HeaderSearch searchHref={labPlayerHref} entries={LAB_SEARCH_ENTRIES} />} />
      <main id="main-content">
        <Suspense fallback={null}>
          <LabCompareBody />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
