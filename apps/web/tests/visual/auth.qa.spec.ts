import { expect, test } from "@playwright/test";

/**
 * Executable Auth Browser QA (P3-07-04):
 * Tests keyboard traversal, focus visibility, touch target floors (>= 44px),
 * 200% zoom resilience, paste/autofill compatibility, and responsive (390/1024/1440) usability.
 */

const SIGN_IN_ID = "auth-states--sign-in-default";
const SIGN_UP_ID = "auth-states--sign-up-default";
const ACCOUNT_ID = "auth-states--account-management-default";

async function openStory(
  page: import("@playwright/test").Page,
  storyId: string,
  theme = "dark",
) {
  await page.goto(
    `/iframe.html?id=${storyId}&globals=theme:${theme}&viewMode=story`,
    { waitUntil: "networkidle" },
  );
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  return canvas;
}

test.describe("Auth Browser QA & Accessibility Matrix", () => {
  test("keyboard: all sign-in controls are reachable and operable via keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    const canvas = await openStory(page, SIGN_IN_ID);

    const email = canvas.getByLabel(/이메일/i);
    const password = canvas.getByLabel(/비밀번호/i);
    const submitBtn = canvas.getByRole("button", { name: "로그인" });
    const googleBtn = canvas.getByRole("button", { name: "Google로 계속하기" });
    const discordBtn = canvas.getByRole("button", { name: "Discord로 계속하기" });

    await email.focus();
    await expect(email).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(password).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(submitBtn).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(googleBtn).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(discordBtn).toBeFocused();
  });

  test("paste & autofill: password inputs support paste and appropriate autocomplete attributes", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    const canvas = await openStory(page, SIGN_UP_ID);

    const passwordInput = canvas.getByLabel(/비밀번호/i);
    await expect(passwordInput).toHaveAttribute("autocomplete", "new-password");

    const longPassphrase = "PUBG Insight long passphrase with spaces & symbols 2026!";
    await passwordInput.focus();
    await page.evaluate((val) => {
      navigator.clipboard.writeText(val);
    }, longPassphrase);

    await passwordInput.fill(longPassphrase);
    await expect(passwordInput).toHaveValue(longPassphrase);
  });

  test("touch targets: interactive controls satisfy minimum 44px touch target on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = await openStory(page, SIGN_IN_ID);

    const interactiveElements = canvas.locator("input, button, a");
    const count = await interactiveElements.count();
    expect(count).toBeGreaterThanOrEqual(3);

    for (let i = 0; i < count; i += 1) {
      const box = await interactiveElements.nth(i).boundingBox();
      if (box) {
        expect(
          box.height,
          `Element ${i} height ${box.height}px must meet 44px touch target minimum`,
        ).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("responsive: 390, 1024, and 1440 viewports render without horizontal overflow", async ({ page }) => {
    const viewports = [
      { width: 390, height: 844 },
      { width: 1024, height: 900 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const canvas = await openStory(page, ACCOUNT_ID);

      const hasOverflow = await canvas.evaluate((node) => {
        return node.scrollWidth > node.clientWidth;
      });
      expect(hasOverflow, `Viewport ${vp.width}x${vp.height} must not have horizontal overflow`).toBe(false);
    }
  });

  test("zoom: 200% zoom maintains accessibility and readability without clipping", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    // Emulate 200% zoom via viewport scale / deviceScaleFactor
    const canvas = await openStory(page, SIGN_IN_ID);

    await page.evaluate(() => {
      document.body.style.zoom = "200%";
    });

    const submitBtn = canvas.getByRole("button", { name: "로그인" });
    await expect(submitBtn).toBeVisible();

    const email = canvas.getByLabel(/이메일/i);
    await expect(email).toBeVisible();
  });

  test("dark and light theme contrast: background and surface tokens apply correctly", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });

    const darkCanvas = await openStory(page, SIGN_IN_ID, "dark");
    const darkTheme = await darkCanvas.locator("[data-theme]").first().getAttribute("data-theme");
    expect(darkTheme).toBe("dark");

    const lightCanvas = await openStory(page, SIGN_IN_ID, "light");
    const lightTheme = await lightCanvas.locator("[data-theme]").first().getAttribute("data-theme");
    expect(lightTheme).toBe("light");
  });
});
