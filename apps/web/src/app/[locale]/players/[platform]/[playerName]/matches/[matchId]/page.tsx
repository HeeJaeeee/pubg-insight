"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { matchDetailQueryOptions } from "@/api/product";
import { AppShell } from "@/ui/navigation";
import { MatchDetailView, PlayerSearchForm } from "@/ui/product";

import styles from "@/app/[locale]/players/[platform]/[playerName]/matches/[matchId]/match-page.module.css";

interface MatchQueryError {
  code?: string;
  detail?: {
    code?: string;
  };
}

export default function PlayerMatchPage() {
  const params = useParams<{
    platform: string;
    playerName: string;
    matchId: string;
  }>();

  const platform = params?.platform ?? "steam";
  const playerName = decodeURIComponent(params?.playerName ?? "");
  const matchId = decodeURIComponent(params?.matchId ?? "");
  const playerHref =
    "/players/" + encodeURIComponent(platform) + "/" + encodeURIComponent(playerName);

  const matchQuery = useQuery(matchDetailQueryOptions(platform, matchId));
  const queryError = matchQuery.error as MatchQueryError | null;
  const matchError = queryError
    ? { code: queryError.detail?.code ?? queryError.code }
    : null;

  return (
    <AppShell
      playerHref={playerHref}
      playerName={playerName}
      activeSection="matches"
      statisticsHref={playerHref + "/statistics"}
      search={
        <PlayerSearchForm
          defaultPlatform={platform}
          defaultPlayerName={playerName}
          isLoading={matchQuery.isLoading}
        />
      }
      utility={
        <Link className={styles.utilityLink} href={playerHref}>
          플레이어로 돌아가기
        </Link>
      }
    >
      <main id="main-content" tabIndex={-1} className={styles.main}>
        <MatchDetailView
          match={matchQuery.data}
          playerName={playerName}
          isLoading={matchQuery.isLoading}
          error={matchError}
          weaponAnalysisHref={(weaponId) =>
            playerHref +
            "?weapon=" +
            encodeURIComponent(weaponId) +
            "&fromMatch=" +
            encodeURIComponent(matchId) +
            "#weapons"
          }
        />
      </main>
    </AppShell>
  );
}
