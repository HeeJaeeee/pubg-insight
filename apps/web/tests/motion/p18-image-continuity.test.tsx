import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const SRC = join(WEB_ROOT, "src");
const MOTION = join(SRC, "motion");
const CONTINUITY = join(MOTION, "imageContinuity.tsx");
const MOTION_INDEX = join(MOTION, "index.ts");
const LOCALIZED = join(MOTION, "localizedTransition.tsx");
const PLAYER = join(SRC, "ui", "product", "PlayerVerticalSlice.tsx");
const ATTACHMENT_RAIL = join(SRC, "ui", "compositions", "AttachmentRail.tsx");

describe("P18 image-led object continuity contract", () => {
  it("owns FLIP image continuity inside the project Motion boundary", () => {
    expect(existsSync(CONTINUITY), "motion/imageContinuity.tsx must exist").toBe(true);
    if (!existsSync(CONTINUITY)) return;

    const index = readFileSync(MOTION_INDEX, "utf8");
    const continuity = readFileSync(CONTINUITY, "utf8");

    expect(index).toContain("ImageContinuityTransition");
    expect(continuity).toContain("useProjectReducedMotion");
    expect(continuity).toContain("getBoundingClientRect");
    expect(continuity).toContain("data-motion-continuity-target");
    expect(continuity).toContain("data-motion-category=\"spatial\"");
    expect(continuity).not.toMatch(/spring|bounce|whileInView|useScroll|parallax/i);
  });

  it("connects weapon selector thumbnails to the dominant weapon render", () => {
    const player = readFileSync(PLAYER, "utf8");
    const localized = readFileSync(LOCALIZED, "utf8");

    expect(player).toContain("data-motion-continuity-source");
    expect(player).toContain("weapon:${w.weapon_item_id}");
    expect(localized).toContain("ImageContinuityTransition");
    expect(localized).toContain("continuitySourceKey");
    expect(localized).toContain('target="weapon-render"');
  });

  it("connects attachment slot imagery to selected attachment evidence imagery", () => {
    const player = readFileSync(PLAYER, "utf8");
    const rail = readFileSync(ATTACHMENT_RAIL, "utf8");

    expect(rail).toContain("data-motion-continuity-source");
    expect(rail).toContain("attachment:${option.id}");
    expect(player).toContain("<ImageContinuityTransition");
    expect(player).toContain("attachment:${selectedAttachment.attachment_item_id}");
    expect(player).toContain('target="attachment-evidence-image"');
  });

  it("keeps reduced motion as immediate final-state equivalence", () => {
    expect(existsSync(CONTINUITY), "motion/imageContinuity.tsx must exist").toBe(true);
    if (!existsSync(CONTINUITY)) return;
    const continuity = readFileSync(CONTINUITY, "utf8");

    expect(continuity).toContain("if (reduced");
    expect(continuity).toContain("duration: pattern.duration");
    expect(continuity).toContain('data-motion-reduced={reduced ? "true" : "false"}');
  });
});
