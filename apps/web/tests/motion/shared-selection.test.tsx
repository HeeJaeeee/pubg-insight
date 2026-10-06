/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "../helpers/render";
import { afterEach, describe, expect, it } from "vitest";

import * as Motion from "../../src/motion";

const WEB_ROOT = join(__dirname, "..", "..");
const SELECTION_PATH = join(WEB_ROOT, "src", "motion", "selection.tsx");
const RAIL_PATH = join(WEB_ROOT, "src", "ui", "compositions", "AttachmentRail.tsx");

afterEach(cleanup);

describe("shared attachment selection continuity (corrective 3-2)", () => {
  it("exports a SharedSelectionMotion primitive", () => {
    expect(typeof (Motion as { SharedSelectionMotion?: unknown }).SharedSelectionMotion).toBe("function");
  });

  it("uses one shared layout identity and the governed selection timing", () => {
    const src = readFileSync(SELECTION_PATH, "utf8");
    expect(src).toContain("layoutId={layoutId}");
    expect(src).toContain('resolveMotionPattern("selection"');
    expect(src).toMatch(/layout:\s*\{\s*duration:\s*pattern\.duration/);
  });

  it("renders only the selected shared indicator and preserves reduced-motion metadata", () => {
    const Shared = (Motion as { SharedSelectionMotion?: React.ComponentType<{ selected: boolean; layoutId: string; children: React.ReactNode }> }).SharedSelectionMotion!;
    const { rerender } = render(
      <Shared selected layoutId="rail-test">
        <span>marker</span>
      </Shared>,
    );
    expect(document.querySelector('[data-shared-selection="true"]')).toBeTruthy();
    expect(document.querySelector('[data-motion-category="selection"]')).toBeTruthy();

    rerender(
      <Shared selected={false} layoutId="rail-test">
        <span>marker</span>
      </Shared>,
    );
    expect(document.querySelector('[data-shared-selection="true"]')).toBeNull();
  });

  it("AttachmentRail scopes one shared indicator across all attachment slots", () => {
    const src = readFileSync(RAIL_PATH, "utf8");
    expect(src).toContain("useId");
    expect(src).toContain("SharedSelectionMotion");
    expect(src).toMatch(/layoutId=\{selectionLayoutId\}/);
  });
});
