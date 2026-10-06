"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { Button } from "@/v2/foundation/primitives";
import { CAPTURED_MATCH_IDS, labMatchCombat } from "@/v2/lab/combatFixtures";
import { DEFAULT_LAB_FIXTURE, LAB_FIXTURES } from "@/v2/lab/fixtures";
import { LAB_NAV, LAB_SEARCH_ENTRIES, labCompareHref, labPlayerHref } from "@/v2/lab/labRoutes";
import { syntheticMastery, syntheticPlayerCombat } from "@/v2/lab/syntheticCombat";
import { PlayerExperience, type PlayerView } from "@/v2/scenes/player/PlayerExperience";
import { CompareLauncher } from "@/v2/shell/CompareLauncher";
import { HeaderSearch } from "@/v2/shell/HeaderSearch";
import { SiteFooter, SiteHeader, ViewToggle } from "@/v2/shell/SiteHeader";

function LabPlayer() {
    const t = useTranslations();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = params.get("fixture") ?? DEFAULT_LAB_FIXTURE;
  const bundle = LAB_FIXTURES[key] ?? LAB_FIXTURES[DEFAULT_LAB_FIXTURE]!;
  const view: PlayerView = params.get("view") === "detail" ? "detail" : "scene";
  const weapon = params.get("weapon");
  const [combatMatchId, setCombatMatchId] = useState<string | null>(null);
  const labMatches = bundle.matches?.matches ?? [];
  const selectedCombatMatch =
    combatMatchId ??
    labMatches.find((m) => CAPTURED_MATCH_IDS.includes(m.match_id))?.match_id ??
    labMatches[0]?.match_id ??
    null;
  // Real captured telemetry only; uncaptured matches render the pending state.
  const selectedMatchCombat = useMemo(() => {
    if (!selectedCombatMatch) return null;
    const mapName = bundle.matches?.matches?.find((m) => m.match_id === selectedCombatMatch)?.map_name ?? null;
    return labMatchCombat(selectedCombatMatch, mapName);
  }, [bundle, selectedCombatMatch]);

  const href = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) (v == null ? next.delete(k) : next.set(k, v));
    return `${pathname}?${next.toString()}`;
  };

  return (
    <>
      <SiteHeader
        homeHref="/lab/home"
        nav={LAB_NAV}
        center={<HeaderSearch searchHref={labPlayerHref} entries={LAB_SEARCH_ENTRIES} defaultPlatform={bundle.player.platform} />}
        utility={
          <>
            <ViewToggle view={view} sceneHref={href({ view: null })} detailHref={href({ view: "detail" })} />
            <a href="/lab/home">{t('로그인')}</a>
          </>
        }
      />
      <main id="main-content">
        <PlayerExperience
          player={bundle.player}
          displayName={params.get("name") ?? undefined}
          season={bundle.season}
          ranked={bundle.ranked}
          lifetime={bundle.lifetime}
          matches={bundle.matches}
          weapons={bundle.weapons}
          attachmentsFor={(id) => bundle.attachments[id] ?? null}
          combat={syntheticPlayerCombat(bundle.matches, bundle.player.account_id ?? "", bundle.player.player_name)}
          combatMatch={{ selectedId: selectedCombatMatch, onSelect: setCombatMatchId, data: selectedMatchCombat }}
          mastery={syntheticMastery(bundle.weapons?.weapons ?? [], bundle.player.account_id ?? "", bundle.player.player_name)}
          view={view}
          selectedWeaponId={weapon}
          onSelectWeapon={(id) => router.replace(href({ weapon: id }), { scroll: false })}
          matchHref={(id) => `/lab/match?fixture=${key}&match=${encodeURIComponent(id)}${view === "detail" ? "&view=detail" : ""}`}
          actions={
            <>
              <CompareLauncher self={{ platform: bundle.player.platform, playerName: bundle.player.player_name }} compareHref={labCompareHref} />
              <Button variant="ghost">{t('☆ 즐겨찾기')}</Button>
            </>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}

export default function LabPlayerPage() {
  return (
    <Suspense fallback={null}>
      <LabPlayer />
    </Suspense>
  );
}
