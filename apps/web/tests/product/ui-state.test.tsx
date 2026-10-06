/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from "../helpers/render";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { PlayerSearchForm } from "@/ui/product/PlayerSearchForm";
import { RecentMatchRail } from "@/ui/product/RecentMatchRail";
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
  useParams: () => ({}),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => cleanup());

describe("Product UI Component State Matrix", () => {
  it("renders PlayerSearchForm with platform selector, nickname input, and search action", () => {
    render(<PlayerSearchForm defaultPlatform="steam" defaultPlayerName="" />);

    expect(screen.getByRole("combobox", { name: /플랫폼|platform/i })).toBeDefined();
    expect(screen.getByRole("textbox", { name: /플레이어|닉네임|player/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /검색|search/i })).toBeDefined();
  }, 15000);

  it("renders RecentMatchRail with deterministic match summaries and placement", () => {
    const matches = [
      {
        match_id: "match-01",
        state: "ready" as const,
        ended_at: "2026-01-02T00:20:00Z",
        placement: 3,
      },
      {
        match_id: "match-02",
        state: "pending" as const,
        ended_at: null,
        placement: null,
      },
    ];

    render(<RecentMatchRail matches={matches} matchHref={(matchId) => "/players/steam/WiskyNINJA/matches/" + matchId} />);

    expect(screen.getByText(/3위|#3/)).toBeDefined();
    expect(screen.getByText("확인 중")).toBeDefined();
    expect(
      screen.getByRole("link", { name: /3위.*경기 상세 보기/ }).getAttribute("href")
    ).toBe("/players/steam/WiskyNINJA/matches/match-01");
    expect(document.body.textContent).not.toMatch(/match-0[12]/i);
  });

  it("renders PlayerVerticalSlice in ready state with PlayerIdentityHeader, WeaponVisualStage, and MetricProvenanceStrip", () => {
    const player = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "ready" as const,
      discovered_match_count: 1,
      ready_match_count: 1,
      partial_match_count: 0,
      updated_at: "2026-09-12T12:00:00Z",
    };

    const matches = [
      {
        match_id: "match-01",
        state: "ready" as const,
        ended_at: "2026-01-02T00:20:00Z",
        placement: 3,
      },
    ];

    const weapons = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "ready" as const,
      pending_match_count: 0,
      provenance: {
        sample_size: 1,
        valid_match_count: 1,
        partial_match_count: 0,
        window_start: "2026-01-02T00:00:00Z",
        window_end: "2026-01-02T00:20:00Z",
        updated_at: "2026-09-12T12:00:00Z",
        parser_version: "1.0.0",
        metric_definition_version: "1.0.0",
      },
      weapons: [
        {
          provenance: {
            sample_size: 1,
            valid_match_count: 1,
            partial_match_count: 0,
            window_start: "2026-01-02T00:00:00Z",
            window_end: "2026-01-02T00:20:00Z",
            updated_at: "2026-09-12T12:00:00Z",
            parser_version: "1.0.0",
            metric_definition_version: "1.0.0",
          },
          weapon_item_id: "Item_Weapon_M416_C",
          valid_match_count: 1,
          usage_match_count: 1,
          usage_rate: 1.0,
          attack_count: 0,
          hit_count: 0,
          kills: 1,
          damage: 37.5,
          average_placement_when_used: 3.0,
          top10_rate_when_used: 1.0,
        },
      ],
    };

    const attachments = {
      platform: "steam",
      player_name: "WiskyNINJA",
      weapon_item_id: "Item_Weapon_M416_C",
      state: "ready" as const,
      pending_match_count: 0,
      provenance: weapons.provenance,
      attachments: [
        {
          provenance: weapons.provenance,
          weapon_item_id: "Item_Weapon_M416_C",
          attachment_item_id: "Item_Attach_Weapon_Upper_ACOG_01_C",
          attachment_usage_match_count: 1,
          weapon_usage_match_count: 1,
          attachment_usage_rate: 1.0,
          average_placement_when_used: 3.0,
          top10_rate_when_used: 1.0,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={player}
        matches={matches}
        weapons={weapons}
        attachments={attachments}
        selectedWeaponId="Item_Weapon_M416_C"
        selectedAttachmentId="Item_Attach_Weapon_Upper_ACOG_01_C"
        onSelectWeapon={() => {}}
        onSelectAttachment={() => {}}
      />
    );

    expect(screen.getByText("WiskyNINJA")).toBeDefined();
    expect(screen.getAllByText(/M416|Item_Weapon_M416_C/).length).toBeGreaterThan(0);
  });

  it("reserves a stable recent-match region while the page query is still loading", () => {
    const player = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "ready" as const,
      discovered_match_count: 2,
      ready_match_count: 2,
      partial_match_count: 0,
      updated_at: "2026-09-12T12:00:00Z",
    };

    render(
      <PlayerVerticalSlice
        player={player}
        showMatchRegion
        matchesLoading
      />
    );

    const region = screen.getByRole("region", { name: "최근 경기" });
    expect(region.className).toBeTruthy();
    const sliceCss = readFileSync(
      join(__dirname, "../../src/ui/product/player-vertical-slice.module.css"),
      "utf8",
    );
    expect(sliceCss).toMatch(/\.matchRegion\s*\{[^}]*min-height:\s*8\.5rem;/s);
    expect(screen.getByRole("status").textContent).toContain("최근 경기 데이터를 불러오는 중입니다.");
  });

  it("renders PlayerVerticalSlice in not_found state cleanly", () => {
    render(
      <PlayerVerticalSlice
        error={{ code: "PLAYER_NOT_FOUND", message: "Player not found" }}
        platform="steam"
        playerName="NoSuchPlayer"
      />
    );

    expect(screen.getAllByText(/찾을 수 없습니다/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("PLAYER_NOT_FOUND");
  });

  it("renders PlayerVerticalSlice in pending state with progress indication", () => {
    const player = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "pending" as const,
      discovered_match_count: 10,
      ready_match_count: 0,
      partial_match_count: 0,
      updated_at: "2026-09-12T12:00:00Z",
    };

    render(<PlayerVerticalSlice player={player} />);

    expect(screen.getByText(/최근 경기 분석을 준비하고 있습니다/)).toBeDefined();
  });

  it("renders PlayerVerticalSlice in stale fallback state with notice", () => {
    const player = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "stale" as const,
      discovered_match_count: 5,
      ready_match_count: 5,
      partial_match_count: 0,
      updated_at: "2026-09-12T12:00:00Z",
    };

    render(<PlayerVerticalSlice player={player} />);

    expect(screen.getByText(/최신 기록을 확인하지 못했습니다/)).toBeDefined();
    expect(document.body.textContent).not.toMatch(/stale|cache|캐시/i);
  });

  it("renders unknown weapon item ID cleanly without crashing", () => {

    const player = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "ready" as const,
      discovered_match_count: 1,
      ready_match_count: 1,
      partial_match_count: 0,
      updated_at: "2026-09-12T12:00:00Z",
    };

    const weapons = {
      platform: "steam",
      player_name: "WiskyNINJA",
      state: "ready" as const,
      pending_match_count: 0,
      provenance: {
        sample_size: 1,
        valid_match_count: 1,
        partial_match_count: 0,
        window_start: "2026-01-02T00:00:00Z",
        window_end: "2026-01-02T00:20:00Z",
        updated_at: "2026-09-12T12:00:00Z",
        parser_version: "1.0.0",
        metric_definition_version: "1.0.0",
      },
      weapons: [
        {
          provenance: {
            sample_size: 1,
            valid_match_count: 1,
            partial_match_count: 0,
            window_start: "2026-01-02T00:00:00Z",
            window_end: "2026-01-02T00:20:00Z",
            updated_at: "2026-09-12T12:00:00Z",
            parser_version: "1.0.0",
            metric_definition_version: "1.0.0",
          },
          weapon_item_id: "Item_Weapon_CustomUnknownGun_C",
          valid_match_count: 1,
          usage_match_count: 1,
          usage_rate: 1.0,
          attack_count: 0,
          hit_count: 0,
          kills: 2,
          damage: 150.0,
          average_placement_when_used: 1.0,
          top10_rate_when_used: 1.0,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={player}
        weapons={weapons}
        selectedWeaponId="Item_Weapon_CustomUnknownGun_C"
      />
    );

    expect(screen.getByText("알 수 없는 무기")).toBeDefined();
    expect(document.body.textContent).not.toContain("Item_Weapon_CustomUnknownGun_C");
  });
});
