import { expect, test } from "@playwright/test";
import {
  cleanPhase7Fixture,
  installApiProxy,
  seedPhase7Fixture,
} from "./support";

const RAW_TOKENS = [
  "Item_Weapon_",
  "Item_Attach_",
  "MATCH_NOT_FOUND",
  "PLAYER_NOT_FOUND",
  "(partial)",
  "parser 1.0.0 · metric 1.0.0",
];

async function expectNoRawTokens(
  page: import("@playwright/test").Page,
): Promise<void> {
  // Mirror the accepted P25 review: user-facing text plus accessible names,
  // never raw HTML (which legitimately carries data-* continuity keys).
  const exposed = await page.evaluate(() => {
    const text = document.body.innerText;
    const accessibility = Array.from(
      document.querySelectorAll<HTMLElement>("[aria-label], [title], img[alt]")
    )
      .flatMap((element) => [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("alt"),
      ])
      .filter(Boolean)
      .join("\n");
    return `${text}\n${accessibility}`;
  });
  for (const token of RAW_TOKENS) {
    expect(exposed, `raw token visible: ${token}`).not.toContain(token);
  }
}

test.describe("P28 Cross-Surface Navigation Proof (R05 -> JRN-07)", () => {
  test.beforeAll(() => seedPhase7Fixture());
  test.afterAll(() => cleanPhase7Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page, { expandWeapons: true });
  });

  test("reaches every frozen public surface from a single journey without backend-only gaps", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("combobox", { name: "플랫폼" }).selectOption("steam");
    await page.getByRole("textbox", { name: "플레이어 닉네임" }).fill("WiskyNINJA");
    await page.getByRole("button", { name: "검색" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA");
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
    await expectNoRawTokens(page);

    const matchSection = page.locator("section[aria-label='최근 경기']");
    await expect(matchSection).toBeVisible();
    await matchSection.getByRole("link").first().click();
    await page.waitForURL("**/players/steam/WiskyNINJA/matches/*");
    await expect(
      page.getByRole("link", { name: "플레이어로 돌아가기" })
    ).toBeVisible();
    await expectNoRawTokens(page);

    await page.getByRole("link", { name: "플레이어로 돌아가기" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA");
    await page.getByRole("link", { name: "상세 통계 보기" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA/statistics");

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    await expect(weaponTable).toBeVisible();
    const addButtons = weaponTable.getByRole("button", { name: /비교에 추가$/ });
    await addButtons.nth(0).click();
    await addButtons.nth(0).click();
    await expect(page.getByRole("table", { name: "무기 비교" })).toBeVisible();
    await expectNoRawTokens(page);

    await page.getByRole("link", { name: "기본 분석으로 돌아가기" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA");

    await page.goto("/account");
    await page.waitForURL("**/login");
    await expect(page.getByRole("button", { name: "로그인" })).toBeVisible();
  });
});
