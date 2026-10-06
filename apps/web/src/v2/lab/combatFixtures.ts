/**
 * LAB ONLY — REAL combat-map / 2D-replay payloads captured from public PUBG match + telemetry
 * data by `tools/capture_lab_combat.py` (the production parser and read models, not mocks).
 * Matches without a capture render the honest "analysing" state instead of invented positions.
 */
import type { MatchCombat, MatchReplay } from "@/api/product";
import m438030e4 from "@/v2/lab/fixtures/combat/438030e4-f9ef-403c-bdfc-23227207dfd2.json";
import mc1b0c9dc from "@/v2/lab/fixtures/combat/c1b0c9dc-ea94-4c95-b739-8a5f7b017a96.json";
import mf34abc0b from "@/v2/lab/fixtures/combat/f34abc0b-e795-4cac-ade6-166fe09cacb5.json";

type Captured = { combat: unknown; replay: unknown };
const CAPTURED: Record<string, Captured> = {
  "438030e4-f9ef-403c-bdfc-23227207dfd2": m438030e4,
  "c1b0c9dc-ea94-4c95-b739-8a5f7b017a96": mc1b0c9dc,
  "f34abc0b-e795-4cac-ade6-166fe09cacb5": mf34abc0b,
};

export const CAPTURED_MATCH_IDS = Object.keys(CAPTURED);

const pending = (matchId: string, mapName: string | null | undefined) => ({
  platform: "steam",
  match_id: matchId,
  state: "pending" as const,
  map_name: mapName ?? null,
});

export function labMatchCombat(matchId: string, mapName?: string | null): MatchCombat {
  return (CAPTURED[matchId]?.combat as MatchCombat) ?? { ...pending(matchId, mapName), account_id: null, team_account_ids: [], events: [], tracks: [] };
}

export function labMatchReplay(matchId: string, mapName?: string | null): MatchReplay {
  return (CAPTURED[matchId]?.replay as MatchReplay) ?? { ...pending(matchId, mapName), account_id: null, players: [], events: [], zones: [] };
}
