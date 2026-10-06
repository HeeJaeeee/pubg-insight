/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from "../helpers/render";
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { PlayerVerticalSlice } from "@/ui/product/PlayerVerticalSlice";
import type {
  AttachmentAnalyticsCollection,
  PlayerSummary,
  WeaponAnalyticsCollection,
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
  account_id: "account.12345",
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
    {
      weapon_item_id: "Item_Weapon_AWM_C",
      valid_match_count: 20,
      usage_match_count: 4,
      usage_rate: 0.2,
      attack_count: 0,
      hit_count: 0,
      kills: 8,
      damage: 1100.0,
      average_placement_when_used: 2.0,
      top10_rate_when_used: 1.0,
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

const mockAttachments: AttachmentAnalyticsCollection = {
  platform: "steam",
  player_name: "Shroud",
  weapon_item_id: "Item_Weapon_HK416_C",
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
  attachments: [
    {
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
      attachment_usage_match_count: 8,
      weapon_usage_match_count: 12,
      attachment_usage_rate: 0.667,
      average_placement_when_used: 2.8,
      top10_rate_when_used: 0.8,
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
    {
      weapon_item_id: "Item_Weapon_HK416_C",
      attachment_item_id: "Item_Attach_Weapon_Lower_Foregrip_C",
      attachment_usage_match_count: 10,
      weapon_usage_match_count: 12,
      attachment_usage_rate: 0.833,
      average_placement_when_used: 3.1,
      top10_rate_when_used: 0.7,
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

describe("Weapon and Attachment Analysis UI Coverage (P6-06)", () => {
  it("surfaces all frozen WeaponAnalytics metrics for the selected weapon", () => {
    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        attachments={mockAttachments}
        selectedWeaponId="Item_Weapon_HK416_C"
      />
    );

    // 1. Usage rate
    expect(screen.getByText("60.0%")).toBeDefined();

    // 2. Kills
    expect(screen.getByText("18")).toBeDefined();

    // 3. Damage
    expect(screen.getByText("2,450.5")).toBeDefined();

    // 4. Average placement
    expect(screen.getByText(/3\.5위/)).toBeDefined();

    // 5. Usage match count / valid match count (frozen fields: usage_match_count & valid_match_count)
    expect(screen.getByText(/12\s*\/\s*20/)).toBeDefined();

    // 6. Top 10 rate when used (frozen field: top10_rate_when_used = 0.75)
    expect(screen.getByText(/75\.0%/)).toBeDefined();
  });

  it("surfaces all frozen AttachmentAnalytics metrics when an attachment is selected", () => {
    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        attachments={mockAttachments}
        selectedWeaponId="Item_Weapon_HK416_C"
        selectedAttachmentId="Item_Attach_Weapon_Muzzle_Compensator_Large_C"
      />
    );

    const attachmentSection = screen.getByTestId("selected-attachment-analytics");
    expect(attachmentSection).toBeDefined();
    const selectedAttachmentImage = within(attachmentSection).getByRole("img", {
      name: /Compensator \(AR, DMR, S12K\) 공식 파츠 렌더/,
    });
    expect(selectedAttachmentImage.getAttribute("src")).toContain(
      "/assets/attachments/Item_Attach_Weapon_Muzzle_Compensator_Large_C.png"
    );

    // 1. Attachment usage match count / weapon usage match count (8 / 12)
    expect(attachmentSection.textContent).toMatch(/8\s*\/\s*12/);

    // 2. Attachment usage rate (66.7%)
    expect(attachmentSection.textContent).toContain("66.7%");

    // 3. Average placement when used (2.8위)
    expect(attachmentSection.textContent).toMatch(/2\.8위/);

    // 4. Top 10 rate when used (80.0%)
    expect(attachmentSection.textContent).toContain("80.0%");
  });

  it("renders a production-observed official weapon with its display name and official asset", () => {
    const productionWeapons: WeaponAnalyticsCollection = {
      ...mockWeapons,
      weapons: [
        {
          weapon_item_id: "Item_Weapon_ACE32_C",
          valid_match_count: 4,
          usage_match_count: 4,
          usage_rate: 1,
          attack_count: 0,
          hit_count: 0,
          kills: 2,
          damage: 217.6,
          average_placement_when_used: 3.3,
          top10_rate_when_used: 1,
          provenance: mockWeapons.provenance,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={productionWeapons}
        selectedWeaponId="Item_Weapon_ACE32_C"
      />
    );

    expect(screen.getByRole("button", { name: "ACE32 선택" })).toBeDefined();
    const renderImage = screen.getByRole("img", { name: "ACE32 공식 렌더" });
    expect(renderImage.getAttribute("src")).toContain(
      "/assets/weapons/rich/ace32.webp"
    );
    expect(
      screen.queryByText("Item_Weapon_ACE32_C (UNKNOWN)")
    ).toBeNull();
  });

  it("renders a dictionary-known production weapon outside the curated class registry with its official name and asset", () => {
    const productionWeapons: WeaponAnalyticsCollection = {
      ...mockWeapons,
      weapons: [
        {
          weapon_item_id: "Item_Weapon_AK47_C",
          valid_match_count: 4,
          usage_match_count: 3,
          usage_rate: 0.75,
          attack_count: 0,
          hit_count: 0,
          kills: 3,
          damage: 412.4,
          average_placement_when_used: 4.0,
          top10_rate_when_used: 0.75,
          provenance: mockWeapons.provenance,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={productionWeapons}
        selectedWeaponId="Item_Weapon_AK47_C"
      />
    );

    expect(screen.getByRole("button", { name: "AKM 선택" })).toBeDefined();
    const renderImage = screen.getByRole("img", { name: "AKM 공식 렌더" });
    expect(renderImage.getAttribute("src")).toContain(
      "/assets/weapons/rich/akm.webp"
    );
    expect(screen.queryByText(/Item_Weapon_AK47_C.*UNKNOWN/)).toBeNull();
  });

  it("renders a dictionary-known production weapon from current official rich imagery when the pinned API PNG is missing", () => {
    const productionWeapons: WeaponAnalyticsCollection = {
      ...mockWeapons,
      weapons: [
        {
          weapon_item_id: "Item_Weapon_JS9_C",
          valid_match_count: 4,
          usage_match_count: 1,
          usage_rate: 0.25,
          attack_count: 0,
          hit_count: 0,
          kills: 1,
          damage: 98.0,
          average_placement_when_used: 8.0,
          top10_rate_when_used: 0.25,
          provenance: mockWeapons.provenance,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={productionWeapons}
        selectedWeaponId="Item_Weapon_JS9_C"
      />
    );

    expect(screen.getByRole("button", { name: "JS9 선택" })).toBeDefined();
    expect(screen.queryByText("JS9 · 공식 렌더 미제공")).toBeNull();
    expect(screen.queryByText(/Item_Weapon_JS9_C.*UNKNOWN/)).toBeNull();
    const js9Image = screen.getByRole("img", { name: "JS9 공식 렌더" });
    expect(js9Image.getAttribute("src")).toContain("/assets/weapons/rich/js9.webp");
  });

  it("displays a user-facing unknown weapon fallback with no fake imagery", () => {
    const unknownWeapons: WeaponAnalyticsCollection = {
      ...mockWeapons,
      weapons: [
        {
          weapon_item_id: "Item_Weapon_UnknownLaser_C",
          valid_match_count: 20,
          usage_match_count: 2,
          usage_rate: 0.1,
          attack_count: 0,
          hit_count: 0,
          kills: 3,
          damage: 350.0,
          average_placement_when_used: 5.0,
          top10_rate_when_used: 0.5,
          provenance: mockWeapons.provenance,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={unknownWeapons}
        selectedWeaponId="Item_Weapon_UnknownLaser_C"
      />
    );

    expect(screen.getByText("알 수 없는 무기")).toBeDefined();
    expect(document.body.textContent).not.toMatch(/UNKNOWN|Item_Weapon_UnknownLaser_C/i);

    // Must not render a fake weapon image
    const weaponVisual = screen.queryByRole("img", { name: /공식 렌더/i });
    expect(weaponVisual).toBeNull();
  });

  it("displays a user-facing unknown attachment fallback with no fake imagery", () => {
    const unknownAttachments: AttachmentAnalyticsCollection = {
      ...mockAttachments,
      attachments: [
        {
          weapon_item_id: "Item_Weapon_HK416_C",
          attachment_item_id: "Item_Attach_Weapon_ProtoScope_99_C",
          attachment_usage_match_count: 3,
          weapon_usage_match_count: 12,
          attachment_usage_rate: 0.25,
          average_placement_when_used: 4.0,
          top10_rate_when_used: 0.5,
          provenance: mockAttachments.provenance,
        },
      ],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        attachments={unknownAttachments}
        selectedWeaponId="Item_Weapon_HK416_C"
        selectedAttachmentId="Item_Attach_Weapon_ProtoScope_99_C"
      />
    );

    expect(screen.getAllByText("알 수 없는 파츠").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/UNKNOWN|Item_Attach_Weapon_ProtoScope_99_C/i);

    // Must NOT render an <img> tag for an unknown attachment
    const attachmentImages = screen.queryAllByRole("img");
    const fakeAttachmentImg = attachmentImages.find((img) =>
      img.getAttribute("src")?.includes("Item_Attach_Weapon_ProtoScope_99_C")
    );
    expect(fakeAttachmentImg).toBeUndefined();
  });

  it("displays actionable empty notice when weapon analytics collection is empty", () => {
    const emptyWeapons: WeaponAnalyticsCollection = {
      ...mockWeapons,
      weapons: [],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={emptyWeapons}
      />
    );

    expect(screen.getByText(/무기 분석 데이터가 없습니다|기록된 무기 데이터가 없습니다/i)).toBeDefined();
  });

  it("displays actionable empty notice when attachment analytics collection is empty", () => {
    const emptyAttachments: AttachmentAnalyticsCollection = {
      ...mockAttachments,
      attachments: [],
    };

    render(
      <PlayerVerticalSlice
        player={mockPlayer}
        weapons={mockWeapons}
        attachments={emptyAttachments}
        selectedWeaponId="Item_Weapon_HK416_C"
      />
    );

    expect(screen.getByText(/장착된 파츠 기록이 없습니다/i)).toBeDefined();
  });
});
