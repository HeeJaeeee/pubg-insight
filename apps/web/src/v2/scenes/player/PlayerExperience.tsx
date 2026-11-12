"use client";
import { useTranslations } from "@/i18n/useTranslations";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";

import type {
  AttachmentAnalyticsCollection,
  LifetimeSummary,
  PlayerCombat,
  PlayerMastery,
  PlayerSummary,
  RankedSummary,
  RecentMatches,
  RecentMatchesMode,
  SeasonSummary,
  WeaponAnalyticsCollection,
} from "@/api/product";
import { V2ViewTransition } from "@/motion/v2";
import type { SyncTone } from "@/v2/data/syncStatus";
import { buildForm, buildIdentity, buildLoadout, filterFormMatches } from "@/v2/model/player";
import { useAnchorLanding } from "@/v2/shell/useAnchorLanding";
import { DetailView, type CombatMatchState } from "@/v2/scenes/detail/DetailView";
import { FormRibbon } from "@/v2/scenes/player/FormRibbon";
import { IdentityScene } from "@/v2/scenes/player/IdentityScene";
import { TourLayer } from "@/v2/tour/TourLayer";
import { LoadoutScene } from "@/v2/scenes/player/LoadoutScene";

export type PlayerView = "scene" | "detail";

export interface PlayerExperienceProps {
  player: PlayerSummary;
  season: SeasonSummary | null | undefined;
  ranked: RankedSummary | null | undefined;
  rankFailed?: boolean;
  lifetime: LifetimeSummary | null | undefined;
  matches: RecentMatches | null | undefined;
  weapons: WeaponAnalyticsCollection | null | undefined;
  attachmentsFor: (weaponId: string) => AttachmentAnalyticsCollection | null | undefined;
  view: PlayerView;
  selectedWeaponId: string | null;
  onSelectWeapon: (weaponId: string) => void;
  matchHref: (matchId: string) => string;
  actions?: ReactNode;
  /** Recent patch badge for the selected loadout weapon. */
  weaponBadge?: (weaponId: string) => ReactNode;
  displayName?: string;
  /** Detail-mode combat analytics: undefined = loading, null = unavailable. */
  combat?: PlayerCombat | null;
  combatMatch?: CombatMatchState;
  mastery?: PlayerMastery | null;
  /**
   * Per-mode recent form from the server's stored history (up to 32 of the selected mode).
   * `request` is called whenever the selected mode card changes; omit to filter client-side.
   */
  modeHistory?: { request: (mode: RecentMatchesMode | null) => void; data: RecentMatches | null | undefined };
  /** Collection status shown under the player's name (see v2/data/syncStatus). */
  sync?: SyncTone | null;
  /** The page opened before every recent match was analysed: how far the rest are. */
  analysisProgress?: { ready: number; total: number } | null;
}

const MODE_GAME_MODES = new Set<string>(["solo", "solo-fpp", "duo", "duo-fpp", "squad", "squad-fpp"]);

/** Server filter for a mode card (ranked → competitive, normal → official). */
export function modeOfCard(card: { source: string; mode: { key: string } } | null): RecentMatchesMode | null {
  if (!card || !MODE_GAME_MODES.has(card.mode.key)) return null;
  return {
    matchType: card.source === "ranked" ? "competitive" : "official",
    gameMode: card.mode.key as RecentMatchesMode["gameMode"],
  };
}


/** Primary scenes and the dense detail layer over the same data; switching crossfades in place. */
export function PlayerExperience(props: PlayerExperienceProps) {
    const t = useTranslations();
  const { player, season, ranked, lifetime, matches, weapons, attachmentsFor, view, selectedWeaponId, onSelectWeapon, matchHref } = props;
  const identity = useMemo(() => buildIdentity(season, ranked, lifetime), [season, ranked, lifetime]);
  const [modeKey, setModeKey] = useState<string | null>(null);
  const activeCard = identity.modes.find((m) => m.key === (modeKey ?? identity.primaryKey)) ?? null;
  const cardMode = modeOfCard(activeCard);
  const requestMode = props.modeHistory?.request;
  const cardModeKey = cardMode ? `${cardMode.matchType}:${cardMode.gameMode}` : null;
  useEffect(() => {
    // The server fills each mode card with its own newest matches from stored history.
    // Keyed by the mode string (a fresh object every render would re-request in a loop).
    if (!requestMode) return;
    const [matchType, gameMode] = cardModeKey ? cardModeKey.split(":") : [];
    requestMode(matchType && gameMode ? ({ matchType, gameMode } as RecentMatchesMode) : null);
  }, [cardModeKey, requestMode]);
  const history = props.modeHistory?.data;
  const historyMatchesCard = Boolean(
    history && cardMode && history.match_type === cardMode.matchType && history.game_mode === cardMode.gameMode,
  );
  const formScope = useMemo(
    // until the per-mode list arrives, filter the newest window client-side (instant switch)
    () => filterFormMatches(historyMatchesCard ? history?.matches : matches?.matches, activeCard),
    [historyMatchesCard, history, matches, activeCard],
  );
  const form = useMemo(() => buildForm(formScope.matches), [formScope]);
  const loadout = useMemo(() => buildLoadout(weapons), [weapons]);
  // "LOADOUT →" from a match lands with the loadout area at the top (scene: stage, detail: weapon table).
  useAnchorLanding("loadout", Boolean(weapons) && (view === "scene" || Boolean(matches)));

  return (
    <>
      <TourLayer page="player" player={player.player_name.toLowerCase()} enabled={view === "scene"} />
      <IdentityScene
        playerName={props.displayName ?? player.player_name}
        platform={player.platform}
        model={identity}
        sync={props.sync ?? null}
        analysisProgress={props.analysisProgress ?? null}
        actions={props.actions}
        selectedKey={activeCard?.key ?? null}
        onSelectMode={setModeKey}
        rankFailed={props.rankFailed}
      />
      <V2ViewTransition key={view} name="v2-player-body" share="auto" enter="auto" default="none">
        <div>
          {view === "detail" ? (
            <DetailView
              season={season}
              ranked={ranked}
              lifetime={lifetime}
              matches={matches?.matches}
              weapons={weapons}
              attachmentsFor={attachmentsFor}
              selectedWeaponId={selectedWeaponId}
              onSelectWeapon={onSelectWeapon}
              matchHref={matchHref}
              combat={props.combat}
              combatMatch={props.combatMatch}
              mastery={props.mastery}
              accountId={player.account_id ?? null}
              platform={player.platform}
              playerName={player.player_name}
            />
          ) : (
            <>
              <FormRibbon
                model={form}
                matchHref={matchHref}
                scopeLabel={activeCard ? `${activeCard.source === "ranked" ? t('랭크') : t("일반")} ${t(activeCard.mode.labelKo)}` : null}
                total={formScope.total}
                unknown={formScope.unknown}
                history={
                  historyMatchesCard && history
                    ? { stored: history.stored_match_count ?? 0, collecting: history.unresolved_match_count ?? 0 }
                    : null
                }
              />
              <LoadoutScene
                model={loadout}
                attachmentsFor={attachmentsFor}
                selectedWeaponId={selectedWeaponId}
                onSelectWeapon={onSelectWeapon}
                weaponBadge={props.weaponBadge}
              />
            </>
          )}
        </div>
      </V2ViewTransition>
    </>
  );
}
