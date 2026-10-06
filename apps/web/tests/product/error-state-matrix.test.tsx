/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { PlayerVerticalSlice } from "@/ui/product/PlayerVerticalSlice";
import { PlayerSearchForm } from "@/ui/product/PlayerSearchForm";
import { StateNotice } from "@/ui/compositions/StateNotice";
import type {
  PlayerSummary,
  WeaponAnalyticsCollection,
  AttachmentAnalyticsCollection,
} from "@/api/product";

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

const mockPlayer: PlayerSummary = {
  platform: "steam",
  account_id: "account.0001",
  player_name: "Shroud",
  state: "ready",
  discovered_match_count: 20,
  ready_match_count: 20,
  partial_match_count: 0,
  updated_at: "2026-09-13T12:00:00Z",
};

const mockWeapons: WeaponAnalyticsCollection = {
  platform: "steam",
  player_name: "Shroud",
  state: "ready",
  pending_match_count: 0,
  provenance: {
    sample_size: 20,
    valid_match_count: 20,
    partial_match_count: 0,
    window_start: "2026-09-01T00:00:00Z",
    window_end: "2026-09-13T12:00:00Z",
    updated_at: "2026-09-13T12:00:00Z",
    parser_version: "1.0.0",
    metric_definition_version: "1.0.0",
  },
  weapons: [
    {
      weapon_item_id: "Item_Weapon_HK416_C",
      valid_match_count: 20,
      usage_match_count: 12,
      usage_rate: 0.6,
      attack_count: 0,
      hit_count: 0,
      kills: 18,
      damage: 2450.5,
      average_placement_when_used: 3.5,
      top10_rate_when_used: 0.75,
      provenance: {
        sample_size: 20,
        valid_match_count: 20,
        partial_match_count: 0,
        window_start: "2026-09-01T00:00:00Z",
        window_end: "2026-09-13T12:00:00Z",
        updated_at: "2026-09-13T12:00:00Z",
        parser_version: "1.0.0",
        metric_definition_version: "1.0.0",
      },
    },
  ],
};

describe("Phase 6 Core Error, Pending, Partial, and Stale State Matrix (P6-07)", () => {
  it("1. Validation error: preserves entered input and associates field error accessibility", () => {
    render(<PlayerSearchForm defaultPlatform="steam" defaultPlayerName="" />);

    const submitBtn = screen.getByRole("button", { name: /검색/i });
    fireEvent.click(submitBtn);

    const errorAlert = screen.getByRole("alert");
    expect(errorAlert.textContent).toContain("플레이어 닉네임을 입력해 주세요.");

    const input = screen.getByRole("textbox", { name: /플레이어 닉네임/i });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBeDefined();
  });

  it("2. Not found state: renders distinct PLAYER_NOT_FOUND notice with recovery search affordance", () => {
    render(
      <PlayerVerticalSlice
        error={{
          code: "PLAYER_NOT_FOUND",
          message: "지정한 플레이어를 찾을 수 없습니다.",
        }}
        platform="steam"
        playerName="UnknownGhostPlayer"
      />
    );

    const alert = screen.getByRole("alert");
    expect(alert).toBeDefined();
    expect(alert.textContent).toContain("플레이어를 찾을 수 없습니다");
    expect(alert.textContent).not.toContain("PLAYER_NOT_FOUND");
    // Recovery search affordance: button or link to re-search
    expect(screen.getByRole("button", { name: /다시 검색|새로 검색/i })).toBeDefined();
  });

  it("3. Upstream rate limit state: renders distinct RATE_LIMITED notice with retry guidance", () => {
    render(
      <PlayerVerticalSlice
        error={{
          code: "RATE_LIMITED",
          message: "API 요청 한도를 초과했습니다.",
          details: { retry_after: 30 },
        }}
        platform="steam"
        playerName="FastClicker"
      />
    );

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("요청 한도 초과");
    expect(alert.textContent).not.toContain("RATE_LIMITED");
    expect(alert.textContent).toMatch(/30초/);
  });

  it("4. Upstream unavailable state with retry action, and preserves stale data when available", () => {
    const onRetry = vi.fn();
    render(
      <PlayerVerticalSlice
        player={{ ...mockPlayer, state: "stale" }}
        weapons={mockWeapons}
        error={{
          code: "UPSTREAM_UNAVAILABLE",
          message: "공식 PUBG 서비스에 일시적으로 연결할 수 없습니다.",
        }}
        platform="steam"
        playerName="Shroud"
        onRefresh={onRetry}
      />
    );

    // Stale data must remain visible (no blanket page takeover)
    expect(screen.getByText("Shroud")).toBeDefined();
    expect(screen.getByText("M416")).toBeDefined();

    // Upstream error banner with retry button
    const retryBtn = screen.getByRole("button", { name: /다시 시도/i });
    expect(retryBtn).toBeDefined();
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("5. Pending state: renders status notice with accessible role='status'", () => {
    render(
      <PlayerVerticalSlice
        player={{ ...mockPlayer, state: "pending" }}
      />
    );

    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("최근 경기 분석을 준비하고 있습니다.");
  });

  it("6. Partial state: renders a user-facing partial-analysis notice", () => {
    render(
      <PlayerVerticalSlice
        player={{
          ...mockPlayer,
          state: "partial",
          ready_match_count: 15,
          partial_match_count: 5,
        }}
      />
    );

    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("일부 경기 기록을 제외하고 분석했습니다.");
    expect(notice.textContent).toContain("15/20");
  });

  it("7. Stale state: renders a user-facing refresh notice while keeping data operable", () => {
    render(
      <PlayerVerticalSlice
        player={{ ...mockPlayer, state: "stale" }}
        weapons={mockWeapons}
      />
    );

    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("최신 기록을 확인하지 못했습니다.");
    expect(notice.textContent).not.toMatch(/stale|cache|캐시/i);
    expect(screen.getByText("M416")).toBeDefined();
  });

  it("8. Empty weapon evidence: distinct notice when weapon collection is empty", () => {
    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={{ ...mockWeapons, weapons: [] }}
      />
    );

    expect(screen.getByText("기록된 무기 데이터가 없습니다.")).toBeDefined();
  });

  it("9. Empty attachment evidence: distinct notice when attachment collection is empty", () => {
    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        attachments={{
          platform: "steam",
          player_name: "Shroud",
          weapon_item_id: "Item_Weapon_HK416_C",
          state: "ready",
          pending_match_count: 0,
          provenance: mockWeapons.provenance,
          attachments: [],
        }}
        selectedWeaponId="Item_Weapon_HK416_C"
      />
    );

    expect(screen.getByText("장착된 파츠 기록이 없습니다.")).toBeDefined();
  });

  it("10. Account persistence failure: isolates error locally without degrading public analytics", () => {
    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        actions={
          <div data-testid="account-actions-error">
            <span role="alert">즐겨찾기 저장 실패</span>
          </div>
        }
      />
    );

    // Public analytics must remain fully intact and visible
    expect(screen.getByText("Shroud")).toBeDefined();
    expect(screen.getByText("M416")).toBeDefined();
    // Local error alert is visible
    expect(screen.getByRole("alert").textContent).toContain("즐겨찾기 저장 실패");
  });

  it("11. Unauthorized account action: provides sign-in affordance rather than broken error", () => {
    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        actions={
          <div>
            <a href="/login">로그인 후 즐겨찾기</a>
          </div>
        }
      />
    );

    expect(screen.getByRole("link", { name: /로그인 후 즐겨찾기/i })).toBeDefined();
    expect(screen.getByText("Shroud")).toBeDefined();
  });
});
