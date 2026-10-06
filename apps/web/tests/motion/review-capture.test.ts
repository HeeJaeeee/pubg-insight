import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SPEC = join(__dirname, "..", "motion-review", "motion-review.spec.ts");

describe("motion review video cleanliness (corrective 3-3)", () => {
  it("does not invoke screenshot capture while Playwright video recording is active", () => {
    const src = readFileSync(SPEC, "utf8");
    expect(src).not.toContain(".screenshot(");
  });

  it("still saves deterministic named webm artifacts", () => {
    const src = readFileSync(SPEC, "utf8");
    expect(src).toContain("video.saveAs");
    expect(src).toContain("weapon-transition");
    expect(src).toContain("attachment-transition");
    expect(src).toContain("provenance-expansion");
  });
});
