/**
 * Lab fixture bundles captured from real public /api/v1 responses
 * (tools/capture_lab_fixtures.mjs). Lab-only; never imported by product routes.
 */
import type {
  AttachmentAnalyticsCollection,
  LifetimeSummary,
  MatchDetail,
  PlayerSummary,
  RankedSummary,
  RecentMatches,
  SeasonSummary,
  WeaponAnalyticsCollection,
} from "@/api/product";
import chocoTaco from "@/v2/lab/fixtures/steam-chocoTaco.json";
import gunerge from "@/v2/lab/fixtures/steam-Yy37768_Gunerge.json";

export interface LabBundle {
  captured_at: string;
  player: PlayerSummary;
  matches: RecentMatches | null;
  weapons: WeaponAnalyticsCollection | null;
  season: SeasonSummary | null;
  ranked: RankedSummary | null;
  lifetime: LifetimeSummary | null;
  attachments: Record<string, AttachmentAnalyticsCollection | null>;
  matchDetails: Record<string, MatchDetail | null>;
}

export const LAB_FIXTURES: Record<string, LabBundle> = {
  chocoTaco: chocoTaco as unknown as LabBundle,
  gunerge: gunerge as unknown as LabBundle,
};

export const DEFAULT_LAB_FIXTURE = "chocoTaco";
