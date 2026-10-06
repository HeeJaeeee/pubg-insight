import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

/**
 * User-reviewable motion artifacts.
 *
 * Three representative interactions run in two projects:
 * - motion-enabled: project MotionProvider runs real motion
 * - reduced: the same information/state changes with spatial interpolation collapsed
 *
 * Each test verifies start/action/end semantics and writes one deterministic
 * webm file. Still screenshots stay in the separate visual lane so screenshot
 * capture cannot contaminate the recorded video stream.
 */

const SCENE_ID = "foundation-weapon-direction--m-416-base";
const ARTIFACT_DIR = resolve(process.cwd(), "test-results", "motion-review-artifacts");

function isReduced(testInfo: TestInfo) {
  return testInfo.project.name === "reduced";
}

function artifactStem(testInfo: TestInfo, base: string) {
  return `${base}${isReduced(testInfo) ? "-reduced" : ""}`;
}

async function openMotionStory(page: Page, testInfo: TestInfo) {
  const motion = isReduced(testInfo) ? "reduced" : "enabled";
  await page.goto(
    `/iframe.html?id=${SCENE_ID}&globals=theme:dark;motion:${motion}&viewMode=story`,
    { waitUntil: "networkidle" },
  );
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);
  return canvas;
}

async function weaponIs(page: Page, weaponId: string) {
  const stage = page.locator(`[data-object="weapon"][data-weapon-id="${weaponId}"]`);
  await expect(stage).toBeVisible();
  const img = stage.locator('[data-object="weapon-visual"] img').last();
  await img.evaluate((el: HTMLImageElement) => el.decode().catch(() => undefined));
  return stage;
}

function weaponCell(page: Page, name: string) {
  return page.locator('[data-object="weapon-switch"] [data-weapon-cell="true"]', {
    hasText: name,
  });
}

async function finishVideo(page: Page, testInfo: TestInfo, base: string) {
  const video = page.video();
  await page.close();
  if (video) {
    await mkdir(ARTIFACT_DIR, { recursive: true });
    await video.saveAs(join(ARTIFACT_DIR, `${artifactStem(testInfo, base)}.webm`));
  }
}

test("weapon transition: M416 → SCAR-L", async ({ page }, testInfo) => {
  const base = "weapon-transition";
  await openMotionStory(page, testInfo);

  await weaponIs(page, "Item_Weapon_HK416_C");
  const visualStage = page.locator('[data-object="weapon-visual"]');
  const startVisualBox = await visualStage.boundingBox();
  expect(startVisualBox).not.toBeNull();
  await page.waitForTimeout(300);

  await weaponCell(page, "SCAR-L").click();
  const stage = page.locator('[data-object="weapon"]');
  const renderTransitions = stage.locator('[data-motion-target="weapon-render"]');
  await expect(renderTransitions.last()).toHaveAttribute(
    "data-motion-reduced",
    isReduced(testInfo) ? "true" : "false",
  );

  // The stage and metric labels stay singular. Only the weapon render may
  // briefly have old/new visual nodes during the spatial cross-slide.
  for (const label of ["사용률", "킬", "대미지", "배치"]) {
    await expect(stage.getByText(label, { exact: true })).toHaveCount(1);
  }
  const metricCellsHaveAtMostOneValue = await stage.locator("dd").evaluateAll((cells) =>
    cells.every((cell) => cell.querySelectorAll('[data-motion-target="metric-value"]').length <= 1),
  );
  expect(metricCellsHaveAtMostOneValue).toBe(true);

  const transitionVisualBox = await visualStage.boundingBox();
  expect(transitionVisualBox).not.toBeNull();
  expect(Math.abs(transitionVisualBox!.height - startVisualBox!.height)).toBeLessThanOrEqual(1);

  const selectedAttachment = page.locator(
    '[data-object="attachment-slot"][data-selected="true"] [aria-pressed="true"]',
  );
  const sharedSelection = page.locator('[data-shared-selection="true"]');
  await expect(sharedSelection).toHaveCount(1);
  const selectedBox = await selectedAttachment.boundingBox();
  const selectionBox = await sharedSelection.boundingBox();
  expect(selectedBox).not.toBeNull();
  expect(selectionBox).not.toBeNull();
  expect(selectionBox!.height).toBeLessThanOrEqual(selectedBox!.height + 1);
  expect(selectionBox!.y + selectionBox!.height).toBeLessThanOrEqual(
    selectedBox!.y + selectedBox!.height + 1,
  );

  if (!isReduced(testInfo)) {
    await expect(renderTransitions).toHaveCount(2);
    await page.waitForTimeout(90);
    const opacities = await renderTransitions.evaluateAll((nodes) =>
      nodes.map((node) => Number.parseFloat(getComputedStyle(node).opacity)),
    );
    expect(opacities).toHaveLength(2);
    expect(opacities.every((opacity) => opacity > 0 && opacity < 1)).toBe(true);
    const sources = await renderTransitions.locator("img").evaluateAll((images) =>
      images.map((image) => image.getAttribute("src") ?? ""),
    );
    expect(sources.some((source) => source.includes("HK416"))).toBe(true);
    expect(sources.some((source) => source.includes("SCAR-L"))).toBe(true);
  }

  const endStage = await weaponIs(page, "Item_Weapon_SCAR-L_C");
  await expect(page.getByText("21.9%")).toBeVisible();
  await page.waitForTimeout(isReduced(testInfo) ? 250 : 520);
  await expect(renderTransitions).toHaveCount(1);
  await expect(endStage.locator('[data-object="weapon-visual"] img')).toHaveAttribute("src", /SCAR-L/);

  await expect(weaponCell(page, "M416")).toBeVisible();
  await expect(weaponCell(page, "SCAR-L")).toBeVisible();
  await finishVideo(page, testInfo, base);
});

test("attachment transition: Compensator → Vertical Foregrip", async ({ page }, testInfo) => {
  const base = "attachment-transition";
  await openMotionStory(page, testInfo);

  const rail = page.locator('[data-object="attachment-rail"]');
  const startSelected = rail.locator('[data-object="attachment-slot"][data-selected="true"]');
  await expect(startSelected).toContainText("Compensator");
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: /하단 레일 Vertical Foregrip/ }).click();

  const endSelected = rail.locator('[data-object="attachment-slot"][data-selected="true"]');
  await expect(endSelected).toContainText("Vertical Foregrip");
  const sharedSelection = rail.locator('[data-shared-selection="true"]');
  await expect(sharedSelection).toHaveCount(1);
  await expect(sharedSelection).toHaveAttribute(
    "data-motion-reduced",
    isReduced(testInfo) ? "true" : "false",
  );
  await expect(endSelected.locator('[data-selection="true"]')).toBeVisible();
  await expect(endSelected.locator('[data-slot-label="true"]')).toContainText("하단 레일");
  await page.waitForTimeout(isReduced(testInfo) ? 250 : 420);

  await finishVideo(page, testInfo, base);
});

test("provenance expansion: closed → open → closed", async ({ page }, testInfo) => {
  const base = "provenance-expansion";
  await openMotionStory(page, testInfo);

  const toggle = page.getByRole("button", { name: /분석 근거 상세/ });
  const detail = page.locator('[data-object="provenance-detail"]');
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.waitForTimeout(300);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(detail.getByText(/telemetry 누락/)).toBeVisible();
  await page.waitForTimeout(isReduced(testInfo) ? 250 : 420);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.waitForTimeout(isReduced(testInfo) ? 250 : 420);
  const strip = detail.locator('[data-object="provenance"]');
  await expect(strip.getByText(/표본/).first()).toBeVisible();

  await finishVideo(page, testInfo, base);
});
