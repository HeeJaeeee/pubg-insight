import type { Page } from "@playwright/test";

import { installP20Fixtures } from "./p20-browser-support";

const READY_MATCH_ID = "match-p20-newest";

function matchPayload(
  matchId: string,
  state: "ready" | "partial" | "stale" | "pending",
) {
  return {
    platform: "steam",
    match_id: matchId,
    state,
    ended_at: "2026-09-24T10:00:00Z",
    participants: [
      {
        account_id: "account.p20-browser",
        player_name: "WiskyNINJA",
        placement: 2,
        weapons: [
          {
            weapon_item_id: "Item_Weapon_HK416_C",
            kills: 3,
            damage: 412.5,
          },
          {
            weapon_item_id: "Item_Weapon_AWM_C",
            kills: 1,
            damage: 187.25,
          },
        ],
      },
      {
        account_id: "account.other",
        player_name: "OtherPlayer",
        placement: 18,
        weapons: [],
      },
    ],
    provenance: null,
  };
}

export const P25_READY_MATCH_ID = READY_MATCH_ID;
export const P25_READY_MATCH_PATH =
  "/players/steam/WiskyNINJA/matches/" + READY_MATCH_ID;

export async function installP25Fixtures(page: Page): Promise<void> {
  await installP20Fixtures(page);

  await page.route("**/api/v1/matches/steam/*", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const matchId = decodeURIComponent(pathname.split("/").at(-1) ?? "");

    if (matchId === "match-p25-not-found") {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({
          detail: {
            code: "MATCH_NOT_FOUND",
            message: "fixture match not found",
          },
        }),
      });
      return;
    }

    const state =
      matchId === "match-p25-partial"
        ? "partial"
        : matchId === "match-p25-stale"
          ? "stale"
          : matchId === "match-p25-pending"
            ? "pending"
            : "ready";

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(matchPayload(matchId, state)),
    });
  });
}
