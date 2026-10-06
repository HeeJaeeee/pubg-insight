/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as Motion from "../../src/motion";

afterEach(cleanup);

const MOTION_DIR = join(__dirname, "..", "..", "src", "motion");

describe("object transition motion primitive (corrective 2-4)", () => {
  it("exports an ObjectTransition primitive for object identity changes", () => {
    expect(typeof (Motion as { ObjectTransition?: unknown }).ObjectTransition).toBe("function");
  });

  it("ObjectTransition uses the spatial category with reduced-motion collapse", () => {
    const src = readFileSync(join(MOTION_DIR, "objectTransition.tsx"), "utf8");
    expect(src).toContain('resolveMotionPattern("spatial"');
    // reduced motion must collapse spatial offset + duration to final state
    expect(src).toMatch(/reduced\s*\?\s*[^:]+:\s*/);
    expect(src).toContain("useProjectReducedMotion");
  });

  it("preserves object continuity without blacking out the whole stage", () => {
    const src = readFileSync(join(MOTION_DIR, "objectTransition.tsx"), "utf8");
    expect(src).toContain("AnimatePresence");
    expect(src).not.toContain("opacity: 0");
    expect(src).toMatch(/exit=\{reduced \? undefined : \{ x: -pattern\.distance \}\}/);
  });

  it("weapon stage no longer remounts the whole render+labels+metrics subtree", () => {
    const stage = readFileSync(
      join(__dirname, "..", "..", "src", "ui", "compositions", "WeaponVisualStage.tsx"),
      "utf8",
    );
    expect(stage).not.toContain("<ObjectTransition");
    expect(stage).toContain("<WeaponRenderTransition");
    expect(stage).toContain("<MetricValueTransition");
  });

  it("composition code still imports motion only through the project boundary", () => {
    const fs = require("node:fs") as typeof import("node:fs");
    for (const file of fs.readdirSync(join(MOTION_DIR))) {
      if (!/\.tsx?$/.test(file)) continue;
      const content = fs.readFileSync(join(MOTION_DIR, file), "utf8");
      // boundary files themselves import the package; nothing outside may
      if (file === "index.ts") continue;
      expect(
        content.includes('from "motion/react"') || content.includes('from "motion"'),
        `${file} is not an approved motion boundary implementation`,
      ).toBe(
        file === "config.tsx" ||
          file === "selection.tsx" ||
          file === "expansion.tsx" ||
          file === "objectTransition.tsx" ||
          file === "localizedTransition.tsx" ||
          file === "imageContinuity.tsx",
      );
    }
  });
});
