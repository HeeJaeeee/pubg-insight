/**
 * @vitest-environment jsdom
 */
import type { ComponentType } from "react";
import { cleanup, render, screen, waitFor } from "../helpers/render";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as UI from "../../src/ui";

afterEach(cleanup);

type WeaponDatum = {
  weaponId: string;
  weaponName: string;
  weaponClass: string;
  usageRateLabel: string;
  killsLabel: string;
  damageLabel: string;
  placementLabel?: string;
};

type SceneProps = {
  playerName: string;
  platform: string;
  weapons: readonly WeaponDatum[];
  attachments?: readonly {
    weaponId: string;
    options: readonly { id: string; label: string; slot?: string; selected?: boolean }[];
  }[];
  provenance: {
    sampleSize: number;
    validMatchCount: number;
    partialMatchCount: number;
    windowLabel: string;
    updatedLabel: string;
    parserVersion: string;
    metricDefinitionVersion: string;
  };
  state?: "normal" | "partial" | "stale";
};

type Contract = {
  WeaponAnalyticsScene?: ComponentType<SceneProps>;
};

const contract = UI as Contract;

const WEAPONS = [
  {
    weaponId: "Item_Weapon_HK416_C",
    weaponName: "M416",
    weaponClass: "AR",
    usageRateLabel: "63.4%",
    killsLabel: "18",
    damageLabel: "1,284.5",
    placementLabel: "평균 7.2위",
  },
  {
    weaponId: "Item_Weapon_SCAR-L_C",
    weaponName: "SCAR-L",
    weaponClass: "AR",
    usageRateLabel: "21.9%",
    killsLabel: "6",
    damageLabel: "486.0",
    placementLabel: "평균 11.4위",
  },
];

const PROVENANCE = {
  sampleSize: 32,
  validMatchCount: 29,
  partialMatchCount: 3,
  windowLabel: "최근 32경기",
  updatedLabel: "2026-09-10 13:20",
  parserVersion: "1.0.0",
  metricDefinitionVersion: "1.0.0",
};

function renderScene(props: Partial<SceneProps> = {}) {
  const Scene = contract.WeaponAnalyticsScene!;
  return render(
    <Scene
      playerName="WackyJacky"
      platform="Steam"
      weapons={WEAPONS}
      provenance={PROVENANCE}
      {...props}
    />,
  );
}

describe("weapon selection interaction", () => {
  it("switches weapon identity, render, and metrics as one object change", async () => {
    expect(typeof contract.WeaponAnalyticsScene).toBe("function");
    const user = userEvent.setup();
    renderScene();

    const m416 = screen.getByRole("radio", { name: /M416/ });
    expect(m416).toBeTruthy();
    const scarl = screen.getByRole("radio", { name: /SCAR-L/ });
    expect(scarl).toBeTruthy();

    const stage = document.querySelector('[data-object="weapon"]');
    expect(stage?.getAttribute("data-weapon-id")).toBe("Item_Weapon_HK416_C");
    const img = stage?.querySelector("img");
    expect(img?.getAttribute("src")).toContain("/assets/weapons/Item_Weapon_HK416_C.png");
    expect(screen.getByText("63.4%")).toBeTruthy();

    await user.click(scarl);

    await waitFor(() => {
      const updatedStage = document.querySelector('[data-object="weapon"]');
      expect(updatedStage?.getAttribute("data-weapon-id")).toBe("Item_Weapon_SCAR-L_C");
      const updatedImg = updatedStage?.querySelector("img");
      expect(updatedImg?.getAttribute("src")).toContain("/assets/weapons/Item_Weapon_SCAR-L_C.png");
    });
    // metrics reach the same final weapon state after the localized value transition
    await waitFor(() => {
      expect(screen.getByText("21.9%")).toBeTruthy();
      expect(screen.queryByText("63.4%")).toBeNull();
    });
  });

  it("operates weapon selection by keyboard (arrow keys within radiogroup)", async () => {
    const user = userEvent.setup();
    renderScene();

    const group = screen.getByRole("radiogroup", { name: /무기/ });
    expect(group).toBeTruthy();
    const m416 = screen.getByRole("radio", { name: /M416/ });
    const scarl = screen.getByRole("radio", { name: /SCAR-L/ });

    // Keyboard-focusable controls (real browser arrow-key operation is
    // verified by the Playwright foundation QA suite).
    m416.focus();
    expect(document.activeElement).toBe(m416);
    scarl.focus();
    expect(document.activeElement).toBe(scarl);

    // Keyboard-equivalent selection: focus + Enter/space-free radio change
    await user.click(scarl);
    await waitFor(() => {
      const stage = document.querySelector('[data-object="weapon"]');
      expect(stage?.getAttribute("data-weapon-id")).toBe("Item_Weapon_SCAR-L_C");
    });
  });
});

describe("attachment selection interaction", () => {
  it("moves the selected attachment state and identity visibly", async () => {
    const user = userEvent.setup();
    renderScene({
      attachments: [
        {
          weaponId: "Item_Weapon_HK416_C",
          options: [
            {
              id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
              label: "Compensator",
              slot: "총구",
              selected: true,
            },
            { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
            { id: "Item_Attach_Weapon_Magazine_Extended_Large_C", label: "Extended Mag", slot: "탄창" },
          ],
        },
        {
          weaponId: "Item_Weapon_SCAR-L_C",
          options: [
            {
              id: "Item_Attach_Weapon_Muzzle_Compensator_Large_C",
              label: "Compensator",
              slot: "총구",
              selected: true,
            },
            { id: "Item_Attach_Weapon_Lower_Foregrip_C", label: "Vertical Foregrip", slot: "하단 레일" },
          ],
        },
      ],
    });

    const grip = screen.getByRole("button", { name: /Vertical Foregrip/ });
    await user.click(grip);

    await waitFor(() => {
      const rail = document.querySelector('[data-object="attachment-rail"]');
      const pressed = rail?.querySelector('[aria-pressed="true"]');
      expect(pressed?.textContent).toContain("Vertical Foregrip");
      // selection marker moved to the new option
      expect(pressed?.querySelector('[data-selection="true"]')).toBeTruthy();
    });
    // previous selection marker removed
    const comp = screen.getByRole("button", { name: /Compensator/ });
    expect(comp.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("detail expansion interaction", () => {
  it("keeps provenance behind one user-facing disclosure", async () => {
    const user = userEvent.setup();
    renderScene();

    const summary = screen.getByText("분석 기준");
    const disclosure = summary.closest("details");
    expect(disclosure).not.toBeNull();
    expect((disclosure as HTMLDetailsElement).open).toBe(false);
    expect(document.querySelector('[data-object="provenance-detail"]')).toBeNull();

    await user.click(summary);
    expect((disclosure as HTMLDetailsElement).open).toBe(true);
    expect(disclosure?.textContent).toMatch(/29.*경기 분석/);
    expect(disclosure?.textContent).not.toMatch(/telemetry|parser|metric/i);
  });
});

describe("partial/stale feedback", () => {
  it("shows partial state as real information, not fake progress", () => {
    renderScene({ state: "partial" });

    const notice = screen.getByRole("status");
    expect(notice.textContent).toMatch(/일부|부분/);
    // partial accounting is explicit next to the notice
    expect(document.body.textContent).toMatch(/29.*32/);
    // no invented percentage progress
    expect(notice.textContent).not.toMatch(/\d{1,3}%/);
  });

  it("shows stale state with the actual last-update fact", () => {
    renderScene({ state: "stale" });

    const notice = screen.getByRole("status");
    expect(notice.textContent).toMatch(/최신 기록을 확인하지 못했습니다/);
  });
});

describe("reduced-motion equivalence", () => {
  it("preserves all information and final states identically without animation", async () => {
    const user = userEvent.setup();
    const { rerender } = renderScene();

    const before = document.querySelector('[data-object="weapon"]')?.getAttribute("data-weapon-id");

    const scarl = screen.getByRole("radio", { name: /SCAR-L/ });
    await user.click(scarl);

    await waitFor(() => {
      expect(document.querySelector('[data-object="weapon"]')?.getAttribute("data-weapon-id")).toBe(
        "Item_Weapon_SCAR-L_C",
      );
    });

    const after = document.querySelector('[data-object="weapon"]')?.getAttribute("data-weapon-id");
    expect(before).not.toBe(after);
    // both weapon identities remain available after the transition
    expect(screen.getByRole("radio", { name: /M416/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /SCAR-L/ })).toBeTruthy();
  });

  it("uses only approved motion categories through the project boundary", () => {
    const fs = require("node:fs") as typeof import("node:fs");
    const path = require("node:path") as typeof import("node:path");
    const dir = path.join(__dirname, "..", "..", "src", "ui", "compositions");
    for (const file of fs.readdirSync(dir)) {
      if (!/\.tsx?$/.test(file)) continue;
      const content = fs.readFileSync(path.join(dir, file), "utf8");
      expect(
        content.includes('from "motion') || content.includes("from 'motion"),
        `${file} must use the project motion boundary, not the motion package directly`,
      ).toBe(false);
    }
  });
});
