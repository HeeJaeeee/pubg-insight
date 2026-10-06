/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as Motion from "../../src/motion";
import { WeaponVisualStage } from "../../src/ui";

afterEach(cleanup);

const WEB_ROOT = join(__dirname, "..", "..");
const STAGE_PATH = join(WEB_ROOT, "src", "ui", "compositions", "WeaponVisualStage.tsx");
const CSS_PATH = join(WEB_ROOT, "src", "ui", "compositions", "compositions.module.css");
const SCENE_PATH = join(WEB_ROOT, "src", "ui", "compositions", "WeaponAnalyticsScene.tsx");
const LOCALIZED_TRANSITION_PATH = join(WEB_ROOT, "src", "motion", "localizedTransition.tsx");

describe("weapon-localized transition corrective 4-1", () => {
  it("exposes dedicated render and metric-value transitions instead of whole-stage ObjectTransition", () => {
    expect(typeof (Motion as { WeaponRenderTransition?: unknown }).WeaponRenderTransition).toBe("function");
    expect(typeof (Motion as { MetricValueTransition?: unknown }).MetricValueTransition).toBe("function");

    const src = readFileSync(STAGE_PATH, "utf8");
    expect(src).not.toContain("<ObjectTransition");
    expect(src).toContain("<WeaponRenderTransition");
    expect(src).toContain("<MetricValueTransition");
  });

  it("keeps metric labels fixed and singular while only values own transition keys", () => {
    const { rerender } = render(
      <WeaponVisualStage
        weaponId="Item_Weapon_HK416_C"
        weaponName="M416"
        weaponClass="AR"
        usageRateLabel="63.4%"
        killsLabel="18"
        damageLabel="1,284.5"
        placementLabel="평균 7.2위"
      />,
    );

    rerender(
      <WeaponVisualStage
        weaponId="Item_Weapon_SCAR-L_C"
        weaponName="SCAR-L"
        weaponClass="AR"
        usageRateLabel="21.9%"
        killsLabel="6"
        damageLabel="486.0"
        placementLabel="평균 11.4위"
      />,
    );

    for (const label of ["사용률", "킬", "대미지", "배치"]) {
      expect(screen.getAllByText(label)).toHaveLength(1);
    }
  });

  it("clips each changing metric value so outgoing and incoming text cannot spill across the cell", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const clipRule = /\.metricValueClip\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(clipRule).toMatch(/overflow:\s*hidden/);
    expect(clipRule).toMatch(/position:\s*relative/);
  });

  it("delegates weapon render changes to the project-owned image continuity boundary", () => {
    const src = readFileSync(LOCALIZED_TRANSITION_PATH, "utf8");
    expect(src).toContain('import { ImageContinuityTransition } from "@/motion/imageContinuity"');
    expect(src).toContain("<ImageContinuityTransition");
    expect(src).toContain("sourceKey={continuitySourceKey}");
    expect(src).toContain('target="weapon-render"');
    expect(src).not.toMatch(/spring|bounce|whileInView|useScroll|parallax/i);
  });

  it("keeps a decode-independent fixed weapon viewport during cross-slide", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const clipRule = /\.weaponRenderClip\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(clipRule).toMatch(/position:\s*relative/);
    expect(clipRule).toMatch(/aspect-ratio:\s*501\s*\/\s*140/);
    expect(clipRule).toMatch(/overflow:\s*hidden/);

    const childRule = /\.weaponRenderClip\s*>\s*\[data-motion-target="weapon-render"\]\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(childRule).toMatch(/position:\s*absolute/);
    expect(childRule).toMatch(/inset:\s*0/);
  });

  it("scopes attachment shared-selection identity per weapon so weapon switches do not morph rail geometry", () => {
    const scene = readFileSync(SCENE_PATH, "utf8");
    expect(scene).toMatch(/<AttachmentRail[\s\S]*?key=\{selectedWeapon\.weaponId\}/);
  });
});
