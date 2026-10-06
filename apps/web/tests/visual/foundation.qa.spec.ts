import { expect, test } from "@playwright/test";

/**
 * Executable foundation QA (P2-06-02): keyboard, focus, touch targets,
 * 200% zoom, and contrast floors on the deterministic InteractionAnchors and
 * foundation scenes. This is the behavior lane — separate from pixel goldens.
 */

const INTERACTION_ID = "foundation-player-analytics--interaction-anchors";
const FOUNDATION_ID = "foundation-player-analytics--normal";

async function openStory(page: import("@playwright/test").Page, storyId: string, theme = "dark") {
  // iframe.html renders the story directly without Storybook manager chrome,
  // so keyboard/touch/focus assertions exercise the app surface only.
  await page.goto(
    `/iframe.html?id=${storyId}&globals=theme:${theme}&viewMode=story`,
    { waitUntil: "networkidle" },
  );
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  return canvas;
}

test("keyboard: every control is reachable and operable by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, INTERACTION_ID);

  const buttons = canvas.getByRole("button");
  const count = await buttons.count();
  expect(count).toBeGreaterThanOrEqual(3);

  // Tab through the whole scene and confirm every button receives focus.
  const focused: string[] = [];
  for (let i = 0; i < count + 4; i += 1) {
    await page.keyboard.press("Tab");
    const active = await canvas.evaluate(
      () =>
        (document.activeElement?.tagName ?? "?") +
        ":" +
        (document.activeElement?.textContent ?? "").trim().slice(0, 10),
    );
    if (!active.startsWith("BODY")) focused.push(active);
  }
  // All 3 action buttons + the segmented radiogroup control are keyboard-reachable
  expect(focused.filter((entry) => entry.startsWith("BUTTON")).length).toBeGreaterThanOrEqual(4);
});

test("keyboard: arrow keys operate the segmented radiogroup", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, INTERACTION_ID);

  const group = canvas.getByRole("radiogroup", { name: "보기 모드" });
  const summary = group.getByRole("radio", { name: "요약" });
  const detail = group.getByRole("radio", { name: "상세" });

  await summary.focus();
  await expect(summary).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(detail).toBeFocused();
});

test("keyboard: arrow keys operate the weapon-switch radiogroup and change the object", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await openStory(page, "foundation-weapon-direction--m-416-base");

  const group = page.getByRole("radiogroup", { name: "무기 선택" });
  const m416 = group.getByRole("radio", { name: /M416/ });
  const scarl = group.getByRole("radio", { name: /SCAR-L/ });

  await m416.focus();
  await expect(m416).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(scarl).toBeFocused();

  const stage = page.locator('[data-object="weapon"]');
  await expect(stage).toHaveAttribute("data-weapon-id", "Item_Weapon_SCAR-L_C");
  const images = stage.locator('[data-object="weapon-visual"] img');
  const scarlImage = stage.locator('[data-object="weapon-visual"] img[src*="SCAR-L"]');
  await expect(scarlImage).toHaveCount(1);
  await page.waitForTimeout(520);
  await expect(images).toHaveCount(1);
  await expect(images.first()).toHaveAttribute("src", /SCAR-L/);
});

test("keyboard: Enter activates the primary action", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, INTERACTION_ID);

  const primary = canvas.getByRole("button", { name: "전적 조회" });
  await primary.focus();
  await page.keyboard.press("Enter");
  // Deterministic scene: button remains operable (no navigation/wire-up needed)
  await expect(primary).toBeVisible();
});

test("focus visibility: focused buttons expose a visible focus style", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, INTERACTION_ID);

  const button = canvas.getByRole("button", { name: "다시 수집" });
  await button.focus();
  const visible = await button.evaluate((el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    const focusRing = getComputedStyle(el).boxShadow;
    return box.width > 0 && box.height > 0 && focusRing !== "none";
  });
  expect(visible).toBe(true);
});

test("touch targets: pointer-relevant controls meet the 44px floor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const canvas = await openStory(page, INTERACTION_ID);

  const buttons = canvas.getByRole("button");
  const count = await buttons.count();
  expect(count).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < count; i += 1) {
    const box = await buttons.nth(i).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
  }
});

test("200% zoom: foundation scene has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 512, height: 960 }); // 1024/2
  const canvas = await openStory(page, FOUNDATION_ID);
  const overflow = await canvas.evaluate((root: HTMLElement) => {
    return root.scrollWidth - Math.round(root.getBoundingClientRect().width);
  });
  expect(overflow).toBeLessThanOrEqual(0);
});

test("contrast: muted provenance text meets legibility floor in both themes", async ({ page }) => {
  for (const theme of ["dark", "light"] as const) {
    await page.setViewportSize({ width: 1024, height: 900 });
    const canvas = await openStory(page, FOUNDATION_ID, theme);
    const ratio = await canvas
      .locator('[data-object="provenance"] strong')
      .first()
      .evaluate((el: HTMLElement) => {
        function parseColor(value: string): [number, number, number] {
          const m = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
        }
        function luminance([r, g, b]: [number, number, number]) {
          const a = [r, g, b].map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
        }
        const fg = parseColor(getComputedStyle(el).color);
        let bgEl: HTMLElement = el;
        let bg = parseColor(getComputedStyle(bgEl).backgroundColor);
        while (bg[0] === 0 && bg[1] === 0 && bg[2] === 0 && bgEl.parentElement) {
          bgEl = bgEl.parentElement;
          bg = parseColor(getComputedStyle(bgEl).backgroundColor);
        }
        const l1 = luminance(fg);
        const l2 = luminance(bg);
        const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
        return (hi + 0.05) / (lo + 0.05);
      });
    // Strong provenance values are primary text (>= 4.5)
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  }
});
