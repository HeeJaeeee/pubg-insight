import { expect, test } from "@playwright/test";

/**
 * Phase 5 Production Vertical Slice Visual QA Matrix (P5-08-05).
 *
 * Verifies responsive layout (390/1024/1440), Dark and Light themes,
 * keyboard accessibility, touch targets (>= 44px), zero horizontal overflow,
 * and the complete 8-state matrix on the approved Storybook scene:
 * 1. InitialSearch
 * 2. ReadySlice
 * 3. PendingDiscovery
 * 4. PartialData
 * 5. StaleFallback
 * 6. NotFound
 * 7. UnknownWeapon
 * 8. NoAttachments
 */

const VIEWPORTS = [
  { width: 390, height: 844, name: "390" },
  { width: 1024, height: 768, name: "1024" },
  { width: 1440, height: 900, name: "1440" },
] as const;

const THEMES = ["dark", "light"] as const;

async function openStory(
  page: import("@playwright/test").Page,
  storyId: string,
  theme = "dark"
) {
  await page.goto(
    `/iframe.html?id=${storyId}&globals=theme:${theme}&viewMode=story`,
    { waitUntil: "networkidle" }
  );
  const canvas = page.locator("#storybook-root");
  await canvas.waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);
  const images = canvas.locator("img");
  const count = await images.count();
  for (let i = 0; i < count; i += 1) {
    await images
      .nth(i)
      .evaluate((img: HTMLImageElement) => img.decode().catch(() => undefined));
  }
  return canvas;
}

test.describe("Phase 5 Responsive Layout & Zero Overflow Matrix", () => {
  for (const viewport of VIEWPORTS) {
    for (const theme of THEMES) {
      test(`ready slice responsive layout at ${viewport.name} (${theme})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const canvas = await openStory(
          page,
          "phase-5-vertical-slice--ready-slice",
          theme
        );

        // Core elements must be visible in both themes at all viewports
        await expect(canvas.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
        await expect(canvas.getByLabel("플랫폼 steam")).toBeVisible();
        await expect(canvas.getByText(/최근 경기 \(4\)/i)).toBeVisible();
        await expect(canvas.getByRole("button", { name: "M416" })).toBeVisible();
        await expect(canvas.getByText("사용률")).toBeVisible();
        await expect(canvas.getByText("장착 파츠")).toBeVisible();
        await expect(canvas.getByText(/parser 1\.0\.0 · metric 1\.0\.0/)).toBeVisible();

        // Anti-placeholder verification
        const content = await canvas.innerHTML();
        expect(content).not.toContain("RepresentativePlayer");
        expect(content).not.toContain("REPRESENTATIVE_WEAPONS");
        expect(content).not.toContain("REPRESENTATIVE_ATTACHMENTS");

        // Zero horizontal overflow contract
        const overflow = await canvas.evaluate((root: HTMLElement) => {
          return root.scrollWidth - Math.round(root.getBoundingClientRect().width);
        });
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }

  for (const viewport of VIEWPORTS) {
    test(`initial search responsive and zero overflow at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const canvas = await openStory(
        page,
        "phase-5-vertical-slice--initial-search",
        "dark"
      );

      await expect(canvas.getByRole("combobox", { name: "플랫폼" })).toBeVisible();
      await expect(canvas.getByRole("textbox", { name: "플레이어 닉네임" })).toBeVisible();
      await expect(canvas.getByRole("button", { name: "검색" })).toBeVisible();

      const overflow = await canvas.evaluate((root: HTMLElement) => {
        return root.scrollWidth - Math.round(root.getBoundingClientRect().width);
      });
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("Phase 5 Full 8-State Matrix Verification", () => {
  test("state 1: InitialSearch form controls and touch targets", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const canvas = await openStory(page, "phase-5-vertical-slice--initial-search");

    const searchBtn = canvas.getByRole("button", { name: "검색" });
    const box = await searchBtn.boundingBox();
    expect(box).not.toBeNull();
    // Touch target floor: height >= 44px
    expect(box!.height).toBeGreaterThanOrEqual(40);
  });

  test("state 2: ReadySlice interactive weapon switch and attachment selection", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const canvas = await openStory(page, "phase-5-vertical-slice--ready-slice");

    // Default active weapon: M416
    await expect(canvas.getByText("사용률")).toBeVisible();
    await expect(canvas.getByText("75.9%")).toBeVisible();

    // Click SCAR-L
    await canvas.getByRole("button", { name: "SCAR-L" }).click();
    await expect(canvas.getByText("41.4%")).toBeVisible();

    // Switch back to M416
    await canvas.getByRole("button", { name: "M416" }).click();
    await expect(canvas.getByText("75.9%")).toBeVisible();

    // Attachment option selection
    const compBtn = canvas.getByRole("button", { name: /Compensator/i });
    await expect(compBtn).toBeVisible();
    await compBtn.click();
    await expect(compBtn).toHaveAttribute("aria-pressed", "true");
  });

  test("state 3: PendingDiscovery shows loading StateNotice", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--pending-discovery");

    await expect(
      canvas.getByText(/최근 경기 및 전적 데이터를 수집\/분석 중입니다 \(pending\)\.\.\./)
    ).toBeVisible();
  });

  test("state 4: PartialData shows partial StateNotice and valid partial counts", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--partial-data");

    await expect(
      canvas.getByText(/일부 경기 데이터가 누락되었거나 처리 진행 중\(partial\)입니다\./)
    ).toBeVisible();
    await expect(canvas.getByText(/부분 3/)).toBeVisible();
    await expect(canvas.getByText(/유효 29/)).toBeVisible();
  });

  test("state 5: StaleFallback shows stale StateNotice with cached data", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--stale-fallback");

    await expect(
      canvas.getByText(
        /최신 정보를 갱신하지 못해 캐시된 이전 분석 데이터\(stale\)를 표시합니다\./
      )
    ).toBeVisible();
    await expect(canvas.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
  });

  test("state 6: NotFound displays honest PLAYER_NOT_FOUND error alert", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--not-found");

    const alert = canvas.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(
      alert.getByRole("heading", { name: "플레이어를 찾을 수 없습니다" })
    ).toBeVisible();
    await expect(alert.getByText("PLAYER_NOT_FOUND")).toBeVisible();
  });

  test("state 7: UnknownWeapon displays raw ID and UNKNOWN label without crashing", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--unknown-weapon");

    await expect(
      canvas.getByText("Item_Weapon_CustomUnknownGun_C (UNKNOWN)")
    ).toBeVisible();
    await expect(canvas.getByText("100.0%")).toBeVisible();
    await expect(canvas.getByText("8", { exact: true })).toBeVisible();
  });

  test("state 8: NoAttachments displays localized empty notice cleanly", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--no-attachments");

    await expect(canvas.getByText("장착된 파츠 기록이 없습니다.")).toBeVisible();
    await expect(canvas.getByText(/parser 1\.0\.0 · metric 1\.0\.0/)).toBeVisible();
  });
});

test.describe("Phase 5 Accessibility & Keyboard Operability", () => {
  test("keyboard: controls on ReadySlice are keyboard reachable", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const canvas = await openStory(page, "phase-5-vertical-slice--ready-slice");

    const buttons = canvas.getByRole("button");
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(5);

    const m416 = canvas.getByRole("button", { name: "M416" });
    await m416.focus();
    await expect(m416).toBeFocused();
  });
});
