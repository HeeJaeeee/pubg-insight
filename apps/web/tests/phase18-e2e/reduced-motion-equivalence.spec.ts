import { expect, test, type Page } from "@playwright/test";
import {
  cleanPhase8Fixture,
  installApiProxy,
  seedPhase8Fixture,
} from "../phase8-e2e/support";

type FinalState = {
  weaponId: string | null;
  weaponSrc: string | null;
  attachmentKey: string | null;
  attachmentSrc: string | null;
  attachmentText: string;
};

async function exerciseObjectFlow(
  page: Page,
  reducedMotion: "reduce" | "no-preference",
): Promise<FinalState> {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion });
  await page.goto("/players/steam/WiskyNINJA");
  await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();

  const selectorOptions = page.locator('[data-p18-role="weapon-selector-option"]');
  await expect(selectorOptions.first()).toBeVisible();
  expect(await selectorOptions.count()).toBeGreaterThanOrEqual(2);

  const weaponStage = page.locator('section[data-object="weapon"]');
  const initialWeaponId = await weaponStage.getAttribute("data-weapon-id");
  expect(initialWeaponId).toBeTruthy();

  await selectorOptions.nth(1).click();
  await expect(weaponStage).not.toHaveAttribute("data-weapon-id", initialWeaponId!);

  await selectorOptions.first().click();
  await expect(weaponStage).toHaveAttribute("data-weapon-id", initialWeaponId!);

  const weaponTarget = page.locator('[data-motion-target="weapon-render"]');
  await expect(weaponTarget).toBeVisible();
  await expect(weaponTarget).toHaveAttribute(
    "data-motion-reduced",
    reducedMotion === "reduce" ? "true" : "false",
  );

  const attachmentOptions = page.locator('[data-object="attachment-slot"] button');
  await expect(attachmentOptions.first()).toBeVisible();
  expect(await attachmentOptions.count()).toBeGreaterThanOrEqual(2);

  await attachmentOptions.nth(1).click();

  const attachmentTarget = page.locator(
    '[data-motion-target="attachment-evidence-image"]',
  );
  await expect(attachmentTarget).toBeVisible();
  await expect(attachmentTarget).toHaveAttribute(
    "data-motion-reduced",
    reducedMotion === "reduce" ? "true" : "false",
  );

  // Wait past the normal 0.28 s spatial budget before comparing final state.
  await page.waitForTimeout(360);

  const weaponImage = page.getByRole("img", { name: /M416 공식 렌더/ }).first();
  const attachmentImage = page.locator(
    '[data-p18-role="selected-attachment-image"]',
  );
  const attachmentEvidence = page.locator(
    '[data-p18-role="attachment-evidence"]',
  );

  await expect(weaponImage).toBeVisible();
  await expect(attachmentImage).toBeVisible();
  await expect(attachmentEvidence).toBeVisible();

  return {
    weaponId: await weaponStage.getAttribute("data-weapon-id"),
    weaponSrc: await weaponImage.getAttribute("src"),
    attachmentKey: await attachmentTarget.getAttribute(
      "data-motion-continuity-target",
    ),
    attachmentSrc: await attachmentImage.getAttribute("src"),
    attachmentText: (await attachmentEvidence.innerText()).replace(/\s+/g, " ").trim(),
  };
}

test.describe("P18 reduced-motion browser equivalence", () => {
  test.beforeAll(() => seedPhase8Fixture());
  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("normal and reduced motion reach the identical weapon/attachment final state", async ({
    page,
  }) => {
    const normal = await exerciseObjectFlow(page, "no-preference");
    const reduced = await exerciseObjectFlow(page, "reduce");

    console.log("P18_MOTION_FINAL_STATE", { normal, reduced });

    expect(reduced).toEqual(normal);
  });
});
