import type { Page } from "@playwright/test";

import { installP20Fixtures } from "./p20-browser-support";

export type P24PlayerVariant = "sparse" | "partial" | "stale" | "long-name";

const LONG_PLAYER_NAME = "VeryLongPUBGPlayerName_ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const variantConfig = {
  sparse: {
    playerName: "SparsePlayer",
    state: "ready",
    discovered: 1,
    ready: 1,
    partial: 0,
    matches: [
      {
        match_id: "match-p24-sparse",
        state: "ready",
        ended_at: "2026-09-25T10:00:00Z",
        placement: 6,
      },
    ],
  },
  partial: {
    playerName: "PartialPlayer",
    state: "partial",
    discovered: 4,
    ready: 3,
    partial: 1,
    matches: [
      {
        match_id: "match-p24-partial-newest",
        state: "ready",
        ended_at: "2026-09-25T10:00:00Z",
        placement: 3,
      },
      {
        match_id: "match-p24-partial-middle",
        state: "partial",
        ended_at: "2026-09-24T10:00:00Z",
        placement: 11,
      },
      {
        match_id: "match-p24-partial-oldest",
        state: "ready",
        ended_at: "2026-09-23T10:00:00Z",
        placement: 7,
      },
      {
        match_id: "match-p24-partial-no-placement",
        state: "partial",
        ended_at: "2026-09-22T10:00:00Z",
        placement: null,
      },
    ],
  },
  stale: {
    playerName: "StalePlayer",
    state: "stale",
    discovered: 3,
    ready: 3,
    partial: 0,
    matches: [
      {
        match_id: "match-p24-stale-newest",
        state: "stale",
        ended_at: "2026-09-24T10:00:00Z",
        placement: 5,
      },
      {
        match_id: "match-p24-stale-middle",
        state: "stale",
        ended_at: "2026-09-23T10:00:00Z",
        placement: 16,
      },
      {
        match_id: "match-p24-stale-oldest",
        state: "stale",
        ended_at: "2026-09-22T10:00:00Z",
        placement: 9,
      },
    ],
  },
  "long-name": {
    playerName: LONG_PLAYER_NAME,
    state: "ready",
    discovered: 3,
    ready: 3,
    partial: 0,
    matches: [
      {
        match_id: "match-p24-long-newest",
        state: "ready",
        ended_at: "2026-09-25T10:00:00Z",
        placement: 1,
      },
      {
        match_id: "match-p24-long-middle",
        state: "ready",
        ended_at: "2026-09-24T10:00:00Z",
        placement: 8,
      },
      {
        match_id: "match-p24-long-oldest",
        state: "ready",
        ended_at: "2026-09-23T10:00:00Z",
        placement: 20,
      },
    ],
  },
} as const;

export function p24VariantPlayerName(variant: P24PlayerVariant): string {
  return variantConfig[variant].playerName;
}

export async function installP24PlayerVariant(
  page: Page,
  variant: P24PlayerVariant,
): Promise<void> {
  await installP20Fixtures(page);
  const config = variantConfig[variant];
  const encodedName = encodeURIComponent(config.playerName);
  const base = `**/api/v1/players/steam/${encodedName}`;

  await page.route(`${base}/matches**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        platform: "steam",
        player_name: config.playerName,
        state: config.state,
        matches: config.matches,
      }),
    });
  });

  await page.route(base, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        platform: "steam",
        account_id: `account.p24.${variant}`,
        player_name: config.playerName,
        state: config.state,
        discovered_match_count: config.discovered,
        ready_match_count: config.ready,
        partial_match_count: config.partial,
        updated_at: "2026-09-25T10:05:00Z",
      }),
    });
  });
}
