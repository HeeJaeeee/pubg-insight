/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as UI from "../../src/ui";

afterEach(cleanup);

const WEB_ROOT = join(__dirname, "..", "..");
const SCENE_PATH = join(WEB_ROOT, "src", "ui", "compositions", "WeaponAnalyticsScene.tsx");
const CSS_PATH = join(WEB_ROOT, "src", "ui", "compositions", "compositions.module.css");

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

function renderScene() {
  const Scene = (UI as {
    WeaponAnalyticsScene?: typeof UI.WeaponAnalyticsScene;
  }).WeaponAnalyticsScene!;
  render(
    <Scene
      playerName="WackyJacky"
      platform="Steam"
      weapons={WEAPONS}
      provenance={{
        sampleSize: 32,
        validMatchCount: 29,
        partialMatchCount: 3,
        windowLabel: "최근 32경기",
        updatedLabel: "2026-09-10 13:20",
        parserVersion: "1.0.0",
        metricDefinitionVersion: "1.0.0",
      }}
    />,
  );
}

describe("weapon selector visual language (corrective 2-2)", () => {
  it("hides the native radio circle from the visual hierarchy", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const switchInput = /\.weaponSwitchInput\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    // visually-hidden pattern: native circle must not be the visual center
    expect(switchInput).toMatch(/appearance:\s*none/);
    expect(switchInput).toMatch(/width:\s*0/);
    expect(switchInput).toMatch(/height:\s*0/);
  });

  it("keeps real radio semantics for a11y while hiding native visuals", () => {
    renderScene();
    const group = screen.getByRole("radiogroup", { name: /무기/ });
    expect(group).toBeTruthy();
    const m416 = screen.getByRole("radio", { name: /M416/ });
    expect(m416).toBeTruthy();
    expect(m416.getAttribute("type")).toBe("radio");
    expect(m416.tagName).toBe("INPUT");
  });

  it("renders each weapon as a loadout strip cell: name + class + selected marker + boundary", () => {
    renderScene();
    const strip = document.querySelector('[data-object="weapon-switch"]');
    expect(strip).toBeTruthy();

    const cells = strip!.querySelectorAll('[data-weapon-cell="true"]');
    expect(cells.length).toBe(2);

    const selectedCell = strip!.querySelector('[data-weapon-cell="true"][data-selected="true"]');
    expect(selectedCell).toBeTruthy();
    // selection is structural: native checked state + selected marker + textual weight
    const selectedInput = selectedCell!.querySelector('input[type="radio"]');
    expect((selectedInput as HTMLInputElement | null)?.checked).toBe(true);
    expect(selectedCell!.querySelector('[data-selection="true"]')).toBeTruthy();
    // class label present as contextual identity
    expect(selectedCell!.textContent).toContain("AR");
  });

  it("selected state is not color-only: marker + weight + boundary in CSS", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const selectedRule = /\.weaponSwitchCell\[data-selected="true"\]\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(selectedRule).toMatch(/border-color/);
    expect(selectedRule).toMatch(/box-shadow/);
    const nameSelected =
      /\.weaponSwitchCell\[data-selected="true"\]\s*\.weaponSwitchName\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(nameSelected).toMatch(/font-weight:\s*var\(--weight-label\)/);
  });

  it("focus indicator is a governed ring on the visual cell, not native outline", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const focusRule = /\.weaponSwitchCell[^{]*:focus-within\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(focusRule).toMatch(/box-shadow:\s*var\(--focus-ring\)/);
  });

  it("uses near-square utilitarian geometry, not pills or big radii", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const cellRule = /\.weaponSwitchCell\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(cellRule).toMatch(/border-radius:\s*var\(--radius-sm\)/);
    expect(cellRule).not.toMatch(/border-radius:\s*(999|50)/);
  });

  it("scene does not render visible native radio circles via opacity traps", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const inputRule = /\.weaponSwitchInput\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    // visually-hidden inputs must not use opacity ghosting that still paints
    expect(inputRule).not.toMatch(/opacity:\s*0\.?\d*/);
  });
});
