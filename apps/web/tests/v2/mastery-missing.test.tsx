// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { PlayerMastery } from "@/api/product";
import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { MasteryPanel } from "@/v2/scenes/mastery/MasteryPanel";

const zero = { total: 0, average: 0, career_best: 0, last_match: 0 };

function mastery(stats: Record<string, unknown>): PlayerMastery {
  return {
    platform: "steam",
    account_id: "account.1",
    player_name: "p",
    season_id: "s",
    survival: { level: 397, tier: 1, xp: 1, total_matches_played: 1408, stats },
    weapons: [],
  } as unknown as PlayerMastery;
}

const show = (m: PlayerMastery) =>
  render(
    <NextIntlProvider locale="en" messages={en}>
      <MasteryPanel mastery={m} />
    </NextIntlProvider>,
  );

describe("survival mastery with missing upstream stats", () => {
  it("replaces an all-zero grid with a note instead of showing #0.0 and 0 min", () => {
    const keys = ["damageDealt", "position", "timeSurvived", "top10", "teammatesRevived", "healed", "distanceTotal", "hotDropLandings", "throwablesThrown"];
    const { container } = show(mastery(Object.fromEntries(keys.map((k) => [k, zero])) as never));
    expect(container.textContent).not.toContain("#0.0");
    expect(screen.getByText(/not provided/i)).toBeTruthy();
  });

  it("keeps real values and hides only an impossible average position", () => {
    const { container } = show(mastery({ damageDealt: { ...zero, average: 178, career_best: 2114 }, position: zero } as never));
    expect(container.textContent).toContain("178");
    expect(container.textContent).not.toContain("#0.0");
  });
});
