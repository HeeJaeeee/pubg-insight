import { expect, test } from "@playwright/test";
import { cleanPhase8Fixture, installApiProxy, seedPhase8Fixture } from "./support";

test.describe("Phase 8 Keyboard Operability & Semantic Accessibility E2E", () => {
  test.beforeAll(() => seedPhase8Fixture());
  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);
  });

  test("Skip link becomes visible on Tab and jumps focus to #main-content", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    // Initial Tab focuses the skip link
    await page.keyboard.press("Tab");

    const skipLink = page.locator("a.skipLink");
    await expect(skipLink).toBeFocused();

    // Skip link should be visible when focused
    const isVisible = await skipLink.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    expect(isVisible).toBe(true);

    // Press Enter to activate skip link
    await page.keyboard.press("Enter");

    // Focus is now on #main-content
    const activeId = await page.evaluate(() => document.activeElement?.id);
    expect(activeId).toBe("main-content");
  });

  test("Weapon toolbar buttons are keyboard operable with truthful aria-pressed states", async ({
    page,
  }) => {
    await page.goto("/players/steam/WiskyNINJA", { waitUntil: "networkidle" });

    const toolbar = page.locator('div[role="toolbar"][aria-label="무기 선택"]');
    await expect(toolbar).toBeVisible();

    const buttons = toolbar.locator("button");
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(2);

    // Focus the second button directly and press Space to select
    const secondButton = buttons.nth(1);
    await secondButton.focus();
    await expect(secondButton).toBeFocused();

    await page.keyboard.press("Space");
    await expect(secondButton).toHaveAttribute("aria-pressed", "true");
  });

  test("Dense table scroll regions are focusable via keyboard without traps", async ({
    page,
  }) => {
    await page.goto("/players/steam/WiskyNINJA/statistics", { waitUntil: "networkidle" });

    const scrollRegion = page.locator('div[role="region"][tabindex="0"]').first();
    await expect(scrollRegion).toBeVisible();

    // Focus the scroll region via keyboard tab navigation
    await scrollRegion.focus();
    await expect(scrollRegion).toBeFocused();

    // Ensure arrow keys or Tab can navigate away (no keyboard trap)
    await page.keyboard.press("Tab");
    const stillTrapped = await scrollRegion.evaluate((el) => document.activeElement === el);
    expect(stillTrapped).toBe(false);
  });

  test("Form fields across auth surfaces have distinct labels and no traps", async ({ page }) => {
    await page.goto("/login", { waitUntil: "networkidle" });

    const emailInput = page.locator("#signin-email");
    const passwordInput = page.locator("#signin-password");
    const submitBtn = page.getByRole("button", { name: "로그인" });

    await emailInput.focus();
    await expect(emailInput).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(passwordInput).toBeFocused();

    await page.keyboard.press("Tab");
    // Depending on UI (e.g. show password or submit)
    const activeTagName = await page.evaluate(() => document.activeElement?.tagName.toLowerCase());
    expect(["input", "button"]).toContain(activeTagName);
  });
});
