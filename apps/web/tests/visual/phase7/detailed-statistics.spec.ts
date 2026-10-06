import { expect, test, type Page, type TestInfo } from "@playwright/test";

const VIEWPORTS = [
  { width: 390, height: 844, name: "390" },
  { width: 1024, height: 900, name: "1024" },
  { width: 1440, height: 1000, name: "1440" },
] as const;

const THEMES = ["dark", "light"] as const;

const STORY = {
  ready: "phase-7-detailed-statistics--ready",
  partial: "phase-7-detailed-statistics--partial",
  sparse: "phase-7-detailed-statistics--sparse",
  comparisonFour: "phase-7-detailed-statistics--comparison-four-operands",
  unknownNull: "phase-7-detailed-statistics--unknown-null-representative",
} as const;

async function openStory(page: Page, storyId: string, theme: "dark" | "light") {
  await page.goto(`/iframe.html?id=${storyId}&globals=theme:${theme}&viewMode=story`, {
    waitUntil: "networkidle",
  });
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);
  return canvas;
}

async function attachCapture(
  page: Page,
  testInfo: TestInfo,
  canvas: import("@playwright/test").Locator,
  name: string
) {
  await testInfo.attach(name, {
    body: await canvas.screenshot({ animations: "disabled" }),
    contentType: "image/png",
  });
  const pageOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(pageOverflow).toBeLessThanOrEqual(0);
}

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`ready dense ${viewport.name} ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const canvas = await openStory(page, STORY.ready, theme);

      await expect(
        canvas.getByRole("heading", { name: "상세 통계", exact: true })
      ).toBeVisible();
      await expect(canvas.getByRole("region", { name: "분석 기준" })).toContainText("표본 32");
      await expect(canvas.getByRole("table", { name: "무기 상세 통계" })).toBeVisible();
      await expect(canvas.locator('[data-state="sparse"]')).toHaveCount(0);

      await attachCapture(
        page,
        testInfo,
        canvas,
        `phase7-ready-${viewport.name}-${theme}.png`
      );
    });
  }
}

test("partial state keeps usable dense tables visible", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, STORY.partial, "dark");

  await expect(canvas.getByText(/일부 경기의 telemetry/)).toBeVisible();
  await expect(canvas.getByRole("table", { name: "무기 상세 통계" })).toBeVisible();
  await attachCapture(page, testInfo, canvas, "phase7-partial-1024-dark.png");
});

test("sparse state keeps sample context and warning visible", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, STORY.sparse, "light");

  await expect(canvas.locator('[data-state="sparse"]')).toContainText(
    "표본이 적어 해석에 주의가 필요합니다."
  );
  await expect(canvas.getByRole("region", { name: "분석 기준" })).toContainText("표본 1");
  await attachCapture(page, testInfo, canvas, "phase7-sparse-1024-light.png");
});

test("four-operand comparison remains scan-oriented on desktop", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const canvas = await openStory(page, STORY.comparisonFour, "dark");
  const matrix = canvas.getByRole("table", { name: "무기 비교" });

  await expect(matrix).toBeVisible();
  await expect(matrix.getByRole("columnheader")).toHaveCount(5);
  await expect(matrix).toContainText("M416");
  await expect(matrix).toContainText("AWM");
  await expect(matrix).toContainText("SCAR-L");
  await expect(matrix).toContainText("Item_Weapon_UnknownBurst_C");
  await expect(matrix).not.toContainText(/winner|score|rank|추천|우승/i);

  await attachCapture(page, testInfo, canvas, "phase7-comparison-four-1440-dark.png");
});

test("four-operand comparison is horizontally contained on mobile", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const canvas = await openStory(page, STORY.comparisonFour, "light");
  const matrix = canvas.getByRole("table", { name: "무기 비교" });

  await expect(matrix).toBeVisible();
  const matrixWrapper = matrix.locator("xpath=..");
  const geometry = await matrixWrapper.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(geometry.scrollWidth).toBeGreaterThanOrEqual(geometry.clientWidth);

  await attachCapture(page, testInfo, canvas, "phase7-comparison-four-390-light.png");
});

test("unknown and null metrics remain explicit", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const canvas = await openStory(page, STORY.unknownNull, "dark");
  const weaponTable = canvas.getByRole("table", { name: "무기 상세 통계" });
  const attachmentTable = canvas.getByRole("table", {
    name: /Item_Weapon_UnknownBurst_C.*파츠 상세 통계/,
  });

  await expect(weaponTable).toContainText("UNKNOWN");
  await expect(weaponTable).toContainText("—");
  await expect(attachmentTable).toContainText("UNKNOWN");
  await expect(attachmentTable).toContainText("—");

  await attachCapture(page, testInfo, canvas, "phase7-unknown-null-1024-dark.png");
});
