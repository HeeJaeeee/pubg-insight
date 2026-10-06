"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { DEFAULT_LAB_FIXTURE, LAB_FIXTURES } from "@/v2/lab/fixtures";
import { labMatchCombat, labMatchReplay } from "@/v2/lab/combatFixtures";
import { LAB_NAV, LAB_SEARCH_ENTRIES, labPlayerHref } from "@/v2/lab/labRoutes";
import { MatchScene } from "@/v2/scenes/match/MatchScene";
import { HeaderSearch } from "@/v2/shell/HeaderSearch";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

function LabMatch() {
    const t = useTranslations();
  const params = useSearchParams();
  const key = params.get("fixture") ?? DEFAULT_LAB_FIXTURE;
  const bundle = LAB_FIXTURES[key] ?? LAB_FIXTURES[DEFAULT_LAB_FIXTURE]!;
  const ids = Object.keys(bundle.matchDetails);
  const matchId = params.get("match") && bundle.matchDetails[params.get("match")!] ? params.get("match")! : ids[0];
  const detail = matchId ? bundle.matchDetails[matchId] : null;
  const header = bundle.matches?.matches?.find((m) => m.match_id === matchId);
  // detail fixtures predate the map/mode fields; the enriched match list carries them
  const match = detail
    ? { ...detail, map_name: detail.map_name ?? header?.map_name ?? null, game_mode: detail.game_mode ?? header?.game_mode ?? null, duration_seconds: detail.duration_seconds ?? header?.duration_seconds ?? null }
    : null;
  const back = `/lab/player?fixture=${key}${params.get("view") === "detail" ? "&view=detail" : ""}`;

  return (
    <>
      <SiteHeader
        homeHref="/lab/home"
        nav={LAB_NAV}
        center={<HeaderSearch searchHref={labPlayerHref} entries={LAB_SEARCH_ENTRIES} defaultPlatform={bundle.player.platform} />}
      />
      <main id="main-content">
        {match ? (
          <MatchScene
            match={match}
            accountId={bundle.player.account_id ?? null}
            playerName={bundle.player.player_name}
            backHref={back}
            weaponHref={(w) => `${back}&weapon=${encodeURIComponent(w)}#loadout`}
            combat={labMatchCombat(match.match_id, match.map_name)}
            replay={labMatchReplay(match.match_id, match.map_name)}
          />
        ) : (
          <p style={{ padding: 40 }}>{t('이 fixture에는 캡처된 경기 상세가 없습니다.')}</p>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

export default function LabMatchPage() {
  return (
    <Suspense fallback={null}>
      <LabMatch />
    </Suspense>
  );
}
