/**
 * @vitest-environment jsdom
 */
import type { ComponentType, ReactNode } from "react";
import { cleanup, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as UI from "../../src/ui";

type FoundationState =
  | "loading"
  | "cached-refreshing"
  | "partial"
  | "empty"
  | "sparse"
  | "normal"
  | "dense"
  | "error"
  | "stale"
  | "unknown-item"
  | "long-name";

type UIContract = {
  FOUNDATION_STATES?: readonly FoundationState[];
  PlayerIdentityHeader?: ComponentType<{
    playerName: string;
    platform: string;
    contextLabel?: string;
  }>;
  WeaponFocusFrame?: ComponentType<{
    weaponName: string;
    usageRateLabel: string;
    killsLabel: string;
    damageLabel: string;
    placementLabel?: string;
    attachmentName?: string;
    visual?: ReactNode;
  }>;
  MetricProvenanceStrip?: ComponentType<{
    sampleSize: number;
    validMatchCount: number;
    partialMatchCount: number;
    windowLabel: string;
    updatedLabel: string;
    parserVersion: string;
    metricDefinitionVersion: string;
  }>;
  StateNotice?: ComponentType<{
    state: Exclude<FoundationState, "normal" | "dense" | "long-name">;
    detail?: string;
  }>;
};

const contract = UI as UIContract;

afterEach(() => cleanup());

describe("PUBG object hierarchy and deterministic state contract", () => {
  it("exports the applicable foundation state matrix", () => {
    expect(contract.FOUNDATION_STATES).toEqual([
      "loading",
      "cached-refreshing",
      "partial",
      "empty",
      "sparse",
      "normal",
      "dense",
      "error",
      "stale",
      "unknown-item",
      "long-name",
    ]);
  });

  it("renders player identity as the dominant PUBG object and preserves long names", () => {
    expect(typeof contract.PlayerIdentityHeader).toBe("function");
    const PlayerIdentityHeader = contract.PlayerIdentityHeader!;
    const longName = "VeryLongPUBGNickname_ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    render(
      <PlayerIdentityHeader
        playerName={longName}
        platform="Steam"
        contextLabel="최근 경기 분석"
      />,
    );

    const root = document.querySelector('[data-object="player"]');
    expect(root).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(longName);
    expect(screen.getByText("Steam")).toBeTruthy();
  });

  it("keeps weapon, attachment, and primary metrics structurally related without KPI cards", () => {
    expect(typeof contract.WeaponFocusFrame).toBe("function");
    const WeaponFocusFrame = contract.WeaponFocusFrame!;

    render(
      <WeaponFocusFrame
        weaponName="M416"
        usageRateLabel="63.4%"
        killsLabel="18"
        damageLabel="1,284.5"
        placementLabel="평균 7.2위"
        attachmentName="Compensator (AR)"
      />,
    );

    expect(document.querySelector('[data-object="weapon"]')).toBeTruthy();
    expect(document.querySelector('[data-object="attachment"]')).toBeTruthy();
    expect(screen.getByText("M416")).toBeTruthy();
    expect(screen.getByText("63.4%")).toBeTruthy();
    expect(screen.getByText("18")).toBeTruthy();
    expect(screen.getByText("1,284.5")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/at a glance|discover|powerful insights/i);
  });

  it("exposes user-facing analysis scope without implementation versions", () => {
    expect(typeof contract.MetricProvenanceStrip).toBe("function");
    const MetricProvenanceStrip = contract.MetricProvenanceStrip!;

    render(
      <MetricProvenanceStrip
        sampleSize={32}
        validMatchCount={29}
        partialMatchCount={3}
        windowLabel="최근 32경기"
        updatedLabel="2026-09-10 13:20"
        parserVersion="1.0.0"
        metricDefinitionVersion="1.0.0"
      />,
    );

    const provenance = document.querySelector('[data-object="provenance"]');
    expect(provenance).toBeTruthy();
    expect(provenance?.textContent).toContain("32");
    expect(provenance?.textContent).toContain("29");
    expect(provenance?.textContent).toContain("3");
    expect(provenance?.textContent).toContain("최근 32경기");
    expect(provenance?.textContent).not.toMatch(/1\.0\.0|parser|metric/i);
  });

  it("communicates partial/error/unknown states with concrete text and no fake progress", () => {
    expect(typeof contract.StateNotice).toBe("function");
    const StateNotice = contract.StateNotice!;

    const { rerender } = render(<StateNotice state="partial" />);
    expect(screen.getByRole("status").textContent).toMatch(/일부|부분/);

    rerender(<StateNotice state="error" detail="다시 시도하세요." />);
    expect(screen.getByRole("alert").textContent).toContain("다시 시도하세요.");

    rerender(<StateNotice state="unknown-item" detail="Item_Unknown_01" />);
    expect(screen.getByRole("status").textContent).toContain("알 수 없는 PUBG 아이템");
    expect(screen.getByRole("status").textContent).not.toContain("Item_Unknown_01");
    expect(document.body.textContent).not.toMatch(/\b\d{1,3}%\b/);
  });
});
