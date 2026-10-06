/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentType, ReactNode } from "react";
import { render, screen } from "../helpers/render";
import { describe, expect, it, vi } from "vitest";

import * as MotionBoundaryModule from "../../src/motion";

type MotionCategory =
  | "selection"
  | "spatial"
  | "data"
  | "expansion"
  | "navigation"
  | "progress"
  | "feedback";

type Pattern = {
  duration: number;
  distance: number;
  interpolateNumbers: boolean;
};

type BoundaryContract = {
  MOTION_CATEGORIES?: readonly MotionCategory[];
  resolveMotionPattern?: (category: MotionCategory, reduced: boolean) => Pattern;
  MotionProvider?: ComponentType<{
    children: ReactNode;
    reducedMotion?: "user" | "always" | "never";
  }>;
  SelectionMotion?: ComponentType<{ selected: boolean; children: ReactNode }>;
  ExpansionMotion?: ComponentType<{ expanded: boolean; children: ReactNode }>;
  ImageContinuityTransition?: ComponentType<{
    transitionKey: string;
    sourceKey?: string;
    target: string;
    className?: string;
    children: ReactNode;
  }>;
};

const boundary = MotionBoundaryModule as BoundaryContract;
const WEB_ROOT = join(__dirname, "..", "..");

describe("reduced-motion contract", () => {
  it("exports exactly the protocol-approved motion categories and no reveal primitive", () => {
    expect(boundary.MOTION_CATEGORIES).toEqual([
      "selection",
      "spatial",
      "data",
      "expansion",
      "navigation",
      "progress",
      "feedback",
    ]);
    expect(boundary.MOTION_CATEGORIES).not.toContain("reveal");
  });

  it("wires the project MotionProvider at the application root", () => {
    const layout = readFileSync(join(WEB_ROOT, "src", "app", "[locale]", "layout.tsx"), "utf8");
    expect(layout).toContain('from "@/motion"');
    expect(layout).toContain("<MotionProvider>");
    expect(layout).toContain("</MotionProvider>");
  });

  it("removes long spatial/count interpolation while preserving the final-state policy", () => {
    expect(
      typeof boundary.resolveMotionPattern,
      "motion boundary must export resolveMotionPattern",
    ).toBe("function");

    const resolve = boundary.resolveMotionPattern!;
    const spatial = resolve("spatial", true);
    const data = resolve("data", true);
    const feedback = resolve("feedback", true);

    expect(spatial.duration).toBe(0);
    expect(spatial.distance).toBe(0);
    expect(data.duration).toBe(0);
    expect(data.interpolateNumbers).toBe(false);
    expect(feedback.duration).toBe(0);
  });

  it("keeps selection, expansion content, and keyboard focus available in forced reduced motion", () => {
    expect(typeof boundary.MotionProvider).toBe("function");
    expect(typeof boundary.SelectionMotion).toBe("function");
    expect(typeof boundary.ExpansionMotion).toBe("function");

    const MotionProvider = boundary.MotionProvider!;
    const SelectionMotion = boundary.SelectionMotion!;
    const ExpansionMotion = boundary.ExpansionMotion!;

    render(
      <MotionProvider reducedMotion="always">
        <SelectionMotion selected>
          <span>선택됨</span>
        </SelectionMotion>
        <ExpansionMotion expanded>
          <button type="button">상세 작업</button>
        </ExpansionMotion>
      </MotionProvider>,
    );

    expect(screen.getByText("선택됨")).toBeTruthy();
    const action = screen.getByRole("button", { name: "상세 작업" });
    expect(action).toBeTruthy();
    action.focus();
    expect(document.activeElement).toBe(action);
  });

  it("keeps image continuity at the identical final state without geometry work in forced reduced motion", () => {
    expect(typeof boundary.MotionProvider).toBe("function");
    expect(typeof boundary.ImageContinuityTransition).toBe("function");

    const MotionProvider = boundary.MotionProvider!;
    const ImageContinuityTransition = boundary.ImageContinuityTransition!;
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");

    render(
      <MotionProvider reducedMotion="always">
        <img data-motion-continuity-source="attachment:test" alt="" />
        <ImageContinuityTransition
          transitionKey="attachment:test"
          sourceKey="attachment:test"
          target="attachment-evidence-image"
        >
          <span>동일 최종 파츠</span>
        </ImageContinuityTransition>
      </MotionProvider>,
    );

    const content = screen.getByText("동일 최종 파츠");
    const target = content.closest("[data-motion-continuity-target]");
    expect(target).toBeTruthy();
    expect(target?.getAttribute("data-motion-reduced")).toBe("true");
    expect(rectSpy).not.toHaveBeenCalled();
    rectSpy.mockRestore();
  });

  it("keeps normal spatial continuity within the restrained P18 timing budget", () => {
    expect(typeof boundary.resolveMotionPattern).toBe("function");
    const spatial = boundary.resolveMotionPattern!("spatial", false);
    expect(spatial.duration).toBeGreaterThanOrEqual(0.16);
    expect(spatial.duration).toBeLessThanOrEqual(0.32);
    expect(spatial.distance).toBeLessThanOrEqual(20);
  });

  it("keeps non-reduced data motion eligible for meaningful interpolation", () => {
    expect(typeof boundary.resolveMotionPattern).toBe("function");
    const data = boundary.resolveMotionPattern!("data", false);
    expect(data.duration).toBeGreaterThan(0);
    expect(data.interpolateNumbers).toBe(true);
  });
});
