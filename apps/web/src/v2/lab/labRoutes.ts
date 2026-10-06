/**
 * LAB ONLY — routing helpers so lab pages behave like the product shell (header search,
 * leaderboard, compare) while staying on captured fixtures. Never imported by product routes.
 */
import type { Leaderboard } from "@/api/product";
import { LAB_NAV } from "@/v2/shell/SiteHeader";
import { DEFAULT_LAB_FIXTURE, LAB_FIXTURES } from "@/v2/lab/fixtures";

export { LAB_NAV };

/** Fixture key whose captured player matches `name` (case-insensitive), else the default fixture. */
export function labFixtureFor(name: string): string {
  const n = name.trim().toLowerCase();
  const hit = Object.entries(LAB_FIXTURES).find(([key, b]) => key.toLowerCase() === n || b.player.player_name.toLowerCase() === n);
  return hit?.[0] ?? DEFAULT_LAB_FIXTURE;
}

export function labPlayerHref(platform: string, name: string): string {
  const fixture = labFixtureFor(name);
  const captured = LAB_FIXTURES[fixture]?.player.player_name.toLowerCase() === name.trim().toLowerCase();
  const q = new URLSearchParams({ fixture });
  // an uncaptured name shows the default fixture under the searched name (lab preview only)
  if (!captured) {
    q.set("platform", platform);
    q.set("name", name.trim());
  }
  return `/lab/player?${q.toString()}`;
}

export function labCompareHref(targets: readonly { platform: string; playerName: string }[]): string {
  const q = new URLSearchParams();
  for (const t of targets) q.append("p", `${t.platform}:${t.playerName}`);
  const s = q.toString();
  return s ? `/lab/compare?${s}` : "/lab/compare";
}

/** Captured fixtures as header-search suggestions. */
export const LAB_SEARCH_ENTRIES = Object.entries(LAB_FIXTURES).map(([key, b]) => ({
  label: b.player.player_name,
  hint: "LAB 캡처",
  href: `/lab/player?fixture=${key}`,
}));

/** Deterministic synthetic leaderboard (no captured leaderboard fixture exists yet). */
export function syntheticLeaderboard(shard: string, mode: string): Leaderboard {
  const tiers = ["Survivor", "Master", "Diamond", "Crystal"];
  const offset = ["squad-fpp", "squad", "duo-fpp", "duo"].indexOf(mode) * 37;
  return {
    shard,
    season_id: "division.bro.official.pc-2018-40",
    game_mode: mode,
    updated_at: "2026-09-28T02:00:00Z",
    entries: Array.from({ length: 500 }, (_, i) => {
      const rp = Math.round(6_400 - offset - i * 7.3);
      const tier = i < 20 ? tiers[0]! : i < 120 ? tiers[1]! : i < 350 ? tiers[2]! : tiers[3]!;
      return {
        rank: i + 1,
        account_id: `account.lab${i}`,
        player_name: i === 0 && mode === "squad-fpp" ? "Yy37768_Gunerge" : `Lab_Ranker_${String(i + 1 + offset).padStart(3, "0")}`,
        rank_points: rp,
        tier,
        sub_tier: tier === "Survivor" || tier === "Master" ? "1" : String(1 + (i % 4)),
        games: 180 - (i % 90),
        wins: 34 - (i % 30),
        kills: 520 - i,
        kda: null,
        average_kills: Math.round((3.4 - i * 0.004) * 100) / 100,
        average_damage: Math.round(640 - i * 0.7),
        average_rank: Math.round((4.1 + i * 0.01) * 10) / 10,
      };
    }),
  };
}
