/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { cleanup, render, screen, within } from "../helpers/render";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FavoritePlayerAction } from "@/ui/product/FavoritePlayerAction";
import { PlayerSeasonSummary } from "@/ui/product/PlayerSeasonSummary";

const WEB_ROOT = join(__dirname, "..", "..");
const HOME_PAGE = join(WEB_ROOT, "src", "app", "[locale]", "page.tsx");
const HOME_CSS = join(WEB_ROOT, "src", "app", "[locale]", "home.module.css");
const SEASON_SUMMARY = join(WEB_ROOT, "src", "ui", "product", "PlayerSeasonSummary.tsx");
const PLAYER_VERTICAL_SLICE = join(WEB_ROOT, "src", "ui", "product", "PlayerVerticalSlice.tsx");
const RECENT_MATCH_CSS = join(WEB_ROOT, "src", "ui", "product", "recent-match-rail.module.css");
const COMPOSITIONS_CSS = join(WEB_ROOT, "src", "ui", "compositions", "compositions.module.css");
const MOTION_DIR = join(WEB_ROOT, "src", "motion");

afterEach(() => cleanup());

describe("P18 anti-slop structural contract", () => {
  it("removes the marketing triptych and makes Home explicitly search/object led", () => {
    const page = readFileSync(HOME_PAGE, "utf8");
    const css = readFileSync(HOME_CSS, "utf8");

    expect(page).not.toContain("01 / OVERVIEW");
    expect(page).not.toContain("02 / WEAPON");
    expect(page).not.toContain("03 / ATTACHMENT");
    expect(page).not.toContain("기본 전적은 빠르게.");
    expect(css).not.toMatch(/grid-template-columns:\s*repeat\(3,\s*1fr\)/);

    // Stable semantic hooks are shared with the browser geometry gate.
    expect(page).toContain('data-p18-role="home-search-primary"');
    expect(page).toContain('data-p18-role="home-subject"');
  });

  it("requires Player Overview to promote one meaningful mode with direct visible mode switching", () => {
    const source = readFileSync(SEASON_SUMMARY, "utf8");

    expect(source).toContain('data-p18-role="primary-competitive-mode"');
    expect(source).toContain('role="tablist"');
    expect(source).toContain('role="tab"');
    expect(source).not.toContain('data-p18-role="secondary-modes"');
    expect(source).not.toContain("다른 모드");
    expect(source).toContain('data-p18-role="rank-empty-compact"');
    expect(source).toContain("selectPrimaryMode");
  });

  it("collapses the production-like zero-mode wall behind one meaningful current mode", () => {
    const { container } = render(
      <PlayerSeasonSummary
        season={{
          platform: "steam",
          account_id: "account.p18-zero-wall",
          player_name: "Latex_Stocking",
          season_id: "division.bro.official.pc-2018-43",
          game_modes: [
            { game_mode: "duo", rounds_played: 0, wins: 0, kills: 0, damage_dealt: 0 },
            { game_mode: "duo-fpp", rounds_played: 0, wins: 0, kills: 0, damage_dealt: 0 },
            { game_mode: "solo", rounds_played: 0, wins: 0, kills: 0, damage_dealt: 0 },
            { game_mode: "solo-fpp", rounds_played: 0, wins: 0, kills: 0, damage_dealt: 0 },
            {
              game_mode: "squad",
              rounds_played: 4,
              wins: 1,
              top10s: 2,
              kills: 5,
              damage_dealt: 699.2,
            },
            { game_mode: "squad-fpp", rounds_played: 0, wins: 0, kills: 0, damage_dealt: 0 },
          ],
        }}
        ranked={{
          platform: "steam",
          account_id: "account.p18-zero-wall",
          player_name: "Latex_Stocking",
          season_id: "division.bro.official.pc-2018-43",
          game_modes: [],
        }}
        lifetime={undefined}
        isLoading={false}
      />
    );

    const seasonRegion = screen.getByRole("region", { name: "현재 시즌 요약" });
    const primary = seasonRegion.querySelector('[data-p18-role="primary-competitive-mode"]');
    expect(primary).not.toBeNull();
    expect(primary?.textContent).toContain("스쿼드 3인칭");
    expect(primary?.textContent).toContain("4경기");
    expect(primary?.textContent).toContain("1승");
    expect(primary?.textContent).toContain("5킬");
    expect(primary?.textContent).not.toContain("듀오");
    expect(within(seasonRegion).queryByRole("tablist")).toBeNull();
    expect(seasonRegion.textContent).not.toContain("division.bro.official");

    const rankRegion = screen.getByRole("region", { name: "랭크 요약" });
    expect(rankRegion.querySelector('[data-p18-role="rank-empty-compact"]')).not.toBeNull();
    expect(within(rankRegion).getByText("랭크 기록 없음")).toBeDefined();

    expect(
      container.querySelectorAll(
        '[aria-label="현재 시즌 요약"] [data-p18-role="primary-competitive-mode"]'
      )
    ).toHaveLength(1);
  });

  it("requires one image-led Match to Weapon to Attachment object flow", () => {
    const source = readFileSync(PLAYER_VERTICAL_SLICE, "utf8");
    const matchCss = readFileSync(RECENT_MATCH_CSS, "utf8");
    const compositionCss = readFileSync(COMPOSITIONS_CSS, "utf8");

    expect(source).toContain('data-p18-role="object-flow"');
    expect(source).toContain('data-p18-role="match-context"');
    expect(source).toContain('data-p18-role="weapon-selector"');
    expect(source).toContain('data-p18-role="weapon-selector-option"');
    expect(source).toContain('data-p18-role="attachment-evidence"');
    expect(source).toContain('data-p18-role="selected-attachment-image"');

    expect(source).not.toContain('background: isSelected');
    expect(matchCss).toMatch(/\.match\s*\{[^}]*background:\s*transparent/s);
    expect(compositionCss).toMatch(/\.railOption\s*\{[^}]*background:\s*transparent/s);
    expect(compositionCss).toMatch(/\.railOption\s*\{[^}]*border:\s*0/s);
  });

  it("uses coherent Korean primary account-action copy", () => {
    render(
      <FavoritePlayerAction
        platform="steam"
        accountId="account.p18"
        playerName="TestPlayer"
        isAuthenticated
        isFavorite={false}
        isDefault={false}
        onToggleFavorite={vi.fn()}
        onToggleDefault={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "즐겨찾기 추가" })).toBeDefined();
    expect(screen.getByRole("button", { name: "기본 플레이어로 설정" })).toBeDefined();
    expect(screen.queryByText(/Add to favorites|Set as default|Remove favorite|Clear default/)).toBeNull();
  });

  it("keeps ambient reveal motion outside the project motion language", () => {
    for (const file of ["config.tsx", "expansion.tsx", "localizedTransition.tsx", "objectTransition.tsx", "selection.tsx"]) {
      const source = readFileSync(join(MOTION_DIR, file), "utf8");
      expect(source).not.toMatch(/whileInView|viewport=|scrollYProgress|useScroll|parallax/i);
    }
  });
});
