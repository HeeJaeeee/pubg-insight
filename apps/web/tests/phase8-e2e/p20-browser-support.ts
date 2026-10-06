import type { Page } from "@playwright/test";

const provenance = {
  sample_size: 3,
  valid_match_count: 3,
  partial_match_count: 0,
  window_start: "2026-09-21T10:00:00Z",
  window_end: "2026-09-24T10:00:00Z",
  updated_at: "2026-09-24T10:05:00Z",
  parser_version: "1.0.0",
  metric_definition_version: "1.0.0",
};

const player = {
  platform: "steam",
  account_id: "account.p20-browser",
  player_name: "WiskyNINJA",
  state: "ready",
  discovered_match_count: 3,
  ready_match_count: 3,
  partial_match_count: 0,
  updated_at: "2026-09-24T10:05:00Z",
};

const matches = {
  platform: "steam",
  player_name: "WiskyNINJA",
  state: "ready",
  matches: [
    {
      match_id: "match-p20-newest",
      state: "ready",
      ended_at: "2026-09-24T10:00:00Z",
      placement: 2,
    },
    {
      match_id: "match-p20-middle",
      state: "ready",
      ended_at: "2026-09-23T10:00:00Z",
      placement: 7,
    },
    {
      match_id: "match-p20-oldest",
      state: "ready",
      ended_at: "2026-09-21T10:00:00Z",
      placement: 14,
    },
  ],
};

const season = {
  platform: "steam",
  account_id: "account.p20-browser",
  player_name: "WiskyNINJA",
  season_id: "division.bro.official.pc-2018-43",
  game_modes: [
    {
      game_mode: "duo",
      rounds_played: 2,
      wins: 0,
      losses: 2,
      top10s: 1,
      kills: 3,
      assists: 0,
      damage_dealt: 280,
      headshot_kills: 1,
      longest_kill: 50,
      revives: 1,
      time_survived: 1800,
      walk_distance: 1800,
      ride_distance: 300,
      swim_distance: 0,
    },
    {
      game_mode: "squad",
      rounds_played: 4,
      wins: 1,
      losses: 3,
      top10s: 2,
      kills: 5,
      assists: 2,
      damage_dealt: 699.2,
      headshot_kills: 2,
      longest_kill: 88,
      revives: 3,
      time_survived: 3900,
      walk_distance: 4200,
      ride_distance: 800,
      swim_distance: 0,
    },
  ],
};

const ranked = {
  platform: "steam",
  account_id: "account.p20-browser",
  player_name: "WiskyNINJA",
  season_id: "division.bro.official.pc-2018-43",
  game_modes: [
    {
      game_mode: "squad",
      matches_played: 8,
      rounds_played: 8,
      wins: 2,
      top10s: 4,
      kills: 18,
      deaths: 6,
      assists: 5,
      current_rank_point: 2740,
      best_rank_point: 2810,
      rank: "Platinum",
      rank_tier: "Platinum-4",
      tier: "Platinum",
    },
  ],
};

const lifetime = {
  platform: "steam",
  account_id: "account.p20-browser",
  player_name: "WiskyNINJA",
  season_id: "lifetime",
  game_modes: [
    {
      game_mode: "squad",
      rounds_played: 48,
      wins: 5,
      losses: 43,
      top10s: 16,
      kills: 72,
      assists: 18,
      damage_dealt: 10840,
      headshot_kills: 20,
      longest_kill: 182,
      revives: 25,
      time_survived: 42000,
      walk_distance: 64000,
      ride_distance: 17000,
      swim_distance: 400,
    },
  ],
};

const weapons = {
  platform: "steam",
  player_name: "WiskyNINJA",
  state: "ready",
  provenance,
  weapons: [
    {
      provenance,
      weapon_item_id: "Item_Weapon_HK416_C",
      valid_match_count: 3,
      usage_match_count: 3,
      usage_rate: 1,
      kills: 5,
      damage: 699.2,
      average_placement_when_used: 5.3,
      top10_rate_when_used: 0.667,
    },
    {
      provenance,
      weapon_item_id: "Item_Weapon_AWM_C",
      valid_match_count: 3,
      usage_match_count: 1,
      usage_rate: 0.333,
      kills: 2,
      damage: 340,
      average_placement_when_used: 2,
      top10_rate_when_used: 1,
    },
  ],
};

function attachments(weaponItemId: string) {
  if (weaponItemId !== "Item_Weapon_HK416_C") {
    return {
      platform: "steam",
      player_name: "WiskyNINJA",
      weapon_item_id: weaponItemId,
      state: "ready",
      provenance,
      attachments: [],
    };
  }

  return {
    platform: "steam",
    player_name: "WiskyNINJA",
    weapon_item_id: weaponItemId,
    state: "ready",
    provenance,
    attachments: [
      {
        provenance,
        weapon_item_id: weaponItemId,
        attachment_item_id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
        attachment_usage_match_count: 2,
        weapon_usage_match_count: 3,
        attachment_usage_rate: 0.667,
        average_placement_when_used: 4,
        top10_rate_when_used: 1,
      },
      {
        provenance,
        weapon_item_id: weaponItemId,
        attachment_item_id: "Item_Attach_Weapon_Lower_Foregrip_C",
        attachment_usage_match_count: 2,
        weapon_usage_match_count: 3,
        attachment_usage_rate: 0.667,
        average_placement_when_used: 5,
        top10_rate_when_used: 0.5,
      },
    ],
  };
}

export async function installP20Fixtures(page: Page): Promise<void> {
  await page.route("**/api/auth/get-session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "null",
    });
  });

  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    let payload: unknown;

    if (pathname.endsWith("/seasons/current/ranked")) {
      payload = ranked;
    } else if (pathname.endsWith("/seasons/current")) {
      payload = season;
    } else if (pathname.endsWith("/lifetime")) {
      payload = lifetime;
    } else if (/\/weapons\/[^/]+\/attachments$/.test(pathname)) {
      const weaponId = decodeURIComponent(pathname.split("/").at(-2) ?? "");
      payload = attachments(weaponId);
    } else if (pathname.endsWith("/weapons")) {
      payload = weapons;
    } else if (pathname.endsWith("/matches")) {
      payload = matches;
    } else if (/\/api\/v1\/players\/steam\/WiskyNINJA$/.test(pathname)) {
      payload = player;
    } else {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ detail: "P20 fixture route not found" }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
  });
}
