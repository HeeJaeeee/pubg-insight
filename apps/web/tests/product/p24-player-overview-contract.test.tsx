/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from "../helpers/render";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PlayerVerticalSlice } from "@/ui/product/PlayerVerticalSlice";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
}));

afterEach(() => cleanup());

const WEB_ROOT = join(__dirname, "..", "..");

function source(relativePath: string): string {
  return readFileSync(join(WEB_ROOT, relativePath), "utf8");
}

const player = {
  platform: "steam",
  player_name: "WiskyNINJA",
  state: "ready" as const,
  discovered_match_count: 4,
  ready_match_count: 4,
  partial_match_count: 0,
  updated_at: "2026-09-25T04:00:00Z",
};

const matches = [
  {
    match_id: "match-p24-01",
    state: "ready" as const,
    ended_at: "2026-09-25T04:00:00Z",
    placement: 2,
  },
  {
    match_id: "match-p24-02",
    state: "ready" as const,
    ended_at: "2026-09-25T03:00:00Z",
    placement: 14,
  },
  {
    match_id: "match-p24-03",
    state: "partial" as const,
    ended_at: "2026-09-25T02:00:00Z",
    placement: 7,
  },
  {
    match_id: "match-p24-04",
    state: "ready" as const,
    ended_at: "2026-09-25T01:00:00Z",
    placement: null,
  },
];

describe("P24 Player overview recovery RED contract", () => {
  it("requires an understandable recent-performance visualization plus a non-visual equivalent", () => {
    render(
      <PlayerVerticalSlice
        player={player}
        matches={matches}
        showMatchRegion
      />,
    );

    const trend = screen.getByRole("region", { name: "최근 경기 흐름" });
    expect(within(trend).getByRole("img", { name: "최근 경기 배치 흐름" })).not.toBeNull();
    expect(within(trend).getByRole("list", { name: "최근 경기 흐름 데이터" })).not.toBeNull();
    expect(trend.textContent).not.toContain("match-p24");
  });

});
