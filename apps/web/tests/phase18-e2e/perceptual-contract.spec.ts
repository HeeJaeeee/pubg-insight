import { expect, test, type Locator, type Page } from "@playwright/test";
import { cleanPhase8Fixture, installApiProxy, seedPhase8Fixture } from "../phase8-e2e/support";

const DESKTOP = { width: 1440, height: 900 };

async function box(locator: Locator) {
  const value = await locator.boundingBox();
  expect(value, "expected visible geometry").not.toBeNull();
  return value!;
}

async function viewport(page: Page) {
  return page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
}

async function openHome(page: Page) {
  await page.goto("/");
  const searchInput = page.getByRole("textbox", { name: "플레이어 닉네임" });
  const search = searchInput.locator("xpath=ancestor::form[1]");
  return { searchInput, search };
}

test.describe("P18 perceptual contract", () => {
  test.beforeAll(() => seedPhase8Fixture());
  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);
    await page.setViewportSize(DESKTOP);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
  });

  test("Home primary search has deliberate desktop prominence", async ({ page }) => {
    const { searchInput, search } = await openHome(page);
    const vp = await viewport(page);
    const searchBox = await box(search);

    console.log("P18_HOME_SEARCH_GEOMETRY", {
      width: searchBox.width,
      widthRatio: searchBox.width / vp.width,
      y: searchBox.y,
      viewport: vp,
    });

    expect(searchBox.y).toBeLessThan(vp.height * 0.45);
    expect(searchBox.width).toBeGreaterThanOrEqual(vp.width * 0.34);

    const inputBox = await box(searchInput);
    const platformBox = await box(page.getByRole("combobox", { name: "플랫폼" }));
    const searchButtonBox = await box(page.getByRole("button", { name: "검색" }));
    expect(inputBox.height).toBeGreaterThanOrEqual(44);
    expect(platformBox.height).toBeGreaterThanOrEqual(44);
    expect(searchButtonBox.height).toBeGreaterThanOrEqual(44);
  });

  test("Home primary composition uses at least 88 percent of the desktop canvas", async ({ page }) => {
    const { search } = await openHome(page);
    const vp = await viewport(page);
    const primarySection = search.locator("xpath=ancestor::section[1]");
    const primaryBox = await box(primarySection);

    console.log("P18_HOME_CANVAS_GEOMETRY", {
      width: primaryBox.width,
      widthRatio: primaryBox.width / vp.width,
      x: primaryBox.x,
      viewport: vp,
    });

    expect(primaryBox.width / vp.width).toBeGreaterThanOrEqual(0.88);
  });

  test("Home exposes a real official PUBG subject above fold", async ({ page }) => {
    await page.goto("/");
    const vp = await viewport(page);
    // P18 §3 amendment 2026-10-30: the subject is the 2D replay demo over the official map art
    const officialRich = page.getByRole("img", { name: /2D 리플레이 시연/ });

    await expect(officialRich, "Home needs a real official PUBG subject above fold").toBeVisible();
    await expect(officialRich.locator('image[href*="/assets/"]').first()).toBeAttached();
    const subjectBox = await box(officialRich);
    console.log("P18_HOME_SUBJECT_GEOMETRY", {
      width: subjectBox.width,
      widthRatio: subjectBox.width / vp.width,
      y: subjectBox.y,
      bottom: subjectBox.y + subjectBox.height,
      viewport: vp,
    });

    expect(subjectBox.y + subjectBox.height).toBeLessThanOrEqual(vp.height);
    expect(subjectBox.width).toBeGreaterThanOrEqual(vp.width * 0.28);
  });

  test("Home contains no marketing slogan/triptych in the primary experience", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByText("기본 전적은 빠르게.", { exact: true }),
      "P18 removes the marketing slogan as a dominant Home object"
    ).toHaveCount(0);
    await expect(page.getByText("01 / OVERVIEW", { exact: true })).toHaveCount(0);
    await expect(page.getByText("02 / WEAPON", { exact: true })).toHaveCount(0);
    await expect(page.getByText("03 / ATTACHMENT", { exact: true })).toHaveCount(0);
  });

  test("Player first flow keeps weapon imagery close and dominant", async ({ page }) => {
    await page.goto("/players/steam/WiskyNINJA");
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();

    const vp = await viewport(page);
    const weaponSection = page.locator("#weapons");
    const weaponTop = await weaponSection.evaluate(
      (el) => el.getBoundingClientRect().top + window.scrollY
    );

    console.log("P18_PLAYER_WEAPON_ENTRY", {
      weaponTop,
      viewportHeight: vp.height,
      viewportMultiples: weaponTop / vp.height,
    });

    expect(
      weaponTop,
      "weapon insight must enter the primary flow before a long wall of repeated mode rows"
    ).toBeLessThanOrEqual(vp.height * 1.45);

    const matchContext = page.locator('[data-p18-role="match-context"]');
    const weaponSelector = page.locator('[data-p18-role="weapon-selector"]');
    await expect(matchContext).toBeVisible();
    await expect(weaponSelector).toBeVisible();

    const matchTop = await matchContext.evaluate(
      (el) => el.getBoundingClientRect().top + window.scrollY
    );
    const selectorTop = await weaponSelector.evaluate(
      (el) => el.getBoundingClientRect().top + window.scrollY
    );

    console.log("P18_OBJECT_FLOW_ORDER", { matchTop, selectorTop, weaponTop });
    expect(matchTop).toBeLessThan(selectorTop);
    expect(selectorTop).toBeLessThanOrEqual(weaponTop + 96);

    const firstSelector = page.locator('[data-p18-role="weapon-selector-option"]').first();
    const selectorStyle = await firstSelector.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        backgroundColor: style.backgroundColor,
        borderTopWidth: style.borderTopWidth,
        borderLeftWidth: style.borderLeftWidth,
      };
    });

    console.log("P18_SELECTOR_SURFACE", selectorStyle);
    expect(selectorStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(selectorStyle.borderTopWidth).toBe("0px");
    expect(selectorStyle.borderLeftWidth).toBe("0px");

    await weaponSection.scrollIntoViewIfNeeded();
    const firstWeapon = page.getByRole("img", { name: /M416 공식 렌더/ }).first();
    await expect(firstWeapon).toBeVisible();
    const weaponBox = await box(firstWeapon);
    const selectorThumb = page.locator('#weapons [role="toolbar"] img').first();
    const thumbBox = await box(selectorThumb);

    console.log("P18_WEAPON_DOMINANCE", {
      weapon: weaponBox,
      selectorThumb: thumbBox,
      widthRatio: weaponBox.width / thumbBox.width,
      heightRatio: weaponBox.height / thumbBox.height,
    });

    expect(weaponBox.width).toBeGreaterThanOrEqual(thumbBox.width * 3);
    expect(weaponBox.height).toBeGreaterThanOrEqual(thumbBox.height * 2.5);
  });

  test("Player primary surface does not expose generic mixed-language action copy", async ({ page }) => {
    await page.goto("/players/steam/WiskyNINJA");
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();

    const mixedCopy = page.getByText(
      /Sign in to favorite|Add to favorites|Set as default|Remove favorite|Clear default/
    );
    expect(await mixedCopy.count()).toBe(0);
  });
});
