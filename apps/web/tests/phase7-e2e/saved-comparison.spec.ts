import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  cleanPhase7Fixture,
  deleteAppAccountData,
  installApiProxy,
  loginViaUI,
  registerAndVerifyUser,
  seedPhase7Fixture,
} from "./support";

async function openAuthenticatedStatistics(
  context: BrowserContext,
  email: string,
  password: string
): Promise<Page> {
  const page = await context.newPage();
  await installApiProxy(page);
  await loginViaUI(page, email, password);
  await page.goto("/players/steam/WiskyNINJA/statistics");
  await expect(
    page.getByRole("heading", { name: "상세 통계", exact: true })
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("table", { name: "무기 상세 통계" })
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "저장된 비교" })).toBeVisible({ timeout: 15_000 });
  return page;
}

async function selectTwoWeapons(page: Page): Promise<void> {
  const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
  const addButtons = weaponTable.getByRole("button", { name: /비교에 추가$/ });
  expect(await addButtons.count()).toBeGreaterThanOrEqual(2);
  await addButtons.first().click();
  await addButtons.first().click();
  await expect(page.getByRole("table", { name: "무기 비교" })).toBeVisible();
}

async function saveCurrentComparison(page: Page, title: string): Promise<void> {
  await page.getByRole("textbox", { name: "비교 이름" }).fill(title);
  await page.getByRole("button", { name: "비교 저장" }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
}

test.describe("Phase 7 Saved Comparison Persistence & Isolation E2E", () => {
  test.beforeAll(() => seedPhase7Fixture());
  test.afterAll(() => cleanPhase7Fixture());

  test("proves save -> reload -> rename -> re-login -> cross-user isolation -> delete -> account cleanup", async ({
    browser,
    request,
  }) => {
    const runId = `${Date.now().toString(36)}-${process.pid}`;
    const emailA = `phase7-cmp-a-${runId}@local.pubg-insight.test`;
    const emailB = `phase7-cmp-b-${runId}@local.pubg-insight.test`;
    const password = `Phase7Comparison#${runId}!secure`;
    const originalTitle = `Phase7 M416 comparison ${runId}`;
    const renamedTitle = `Phase7 renamed comparison ${runId}`;
    const cleanupTitle = `Phase7 cleanup comparison ${runId}`;

    await registerAndVerifyUser(request, emailA, password);
    await registerAndVerifyUser(request, emailB, password);

    // User A saves a recipe using real fixture-backed analytics.
    const contextA1 = await browser.newContext();
    const pageA1 = await openAuthenticatedStatistics(contextA1, emailA, password);
    await selectTwoWeapons(pageA1);
    await saveCurrentComparison(pageA1, originalTitle);

    // Reload proves the server-owned recipe survives browser navigation.
    await pageA1.reload();
    await expect(pageA1.getByRole("table", { name: "무기 상세 통계" })).toBeVisible({ timeout: 15_000 });
    await expect(pageA1.getByText(originalTitle, { exact: true })).toBeVisible({ timeout: 15_000 });

    // Rename is persisted, not just local component state.
    const renameInput = pageA1.getByRole("textbox", {
      name: `${originalTitle} 새 이름`,
    });
    await renameInput.fill(renamedTitle);
    await pageA1.getByRole("button", { name: `${originalTitle} 이름 변경` }).click();
    await expect(pageA1.getByText(renamedTitle, { exact: true })).toBeVisible();
    await pageA1.reload();
    await expect(pageA1.getByRole("table", { name: "무기 상세 통계" })).toBeVisible({ timeout: 15_000 });
    await expect(pageA1.getByText(renamedTitle, { exact: true })).toBeVisible({ timeout: 15_000 });
    await contextA1.close();

    // A fresh browser context is equivalent to sign-out/session disposal; signing in again
    // must reload the same owner-scoped recipe from PostgreSQL.
    const contextA2 = await browser.newContext();
    const pageA2 = await openAuthenticatedStatistics(contextA2, emailA, password);
    await expect(pageA2.getByText(renamedTitle, { exact: true })).toBeVisible();

    // User B gets a distinct JWT subject and must not observe User A's recipe.
    const contextB = await browser.newContext();
    const pageB = await openAuthenticatedStatistics(contextB, emailB, password);
    await expect(pageB.getByText(renamedTitle, { exact: true })).toHaveCount(0);
    await expect(pageB.getByText("저장된 비교가 없습니다.")).toBeVisible();
    await contextB.close();

    // Explicit owner delete removes the recipe and remains removed after reload.
    await pageA2.getByRole("button", { name: `${renamedTitle} 삭제` }).click();
    await expect(pageA2.getByText(renamedTitle, { exact: true })).toHaveCount(0);
    await pageA2.reload();
    await expect(pageA2.getByRole("table", { name: "무기 상세 통계" })).toBeVisible({ timeout: 15_000 });
    await expect(pageA2.getByText("저장된 비교가 없습니다.")).toBeVisible({ timeout: 15_000 });

    // Recreate one recipe, then the app account-data cleanup boundary must remove it too.
    await selectTwoWeapons(pageA2);
    await saveCurrentComparison(pageA2, cleanupTitle);
    await deleteAppAccountData(pageA2);
    await pageA2.reload();
    await expect(pageA2.getByRole("table", { name: "무기 상세 통계" })).toBeVisible({ timeout: 15_000 });
    await expect(pageA2.getByText(cleanupTitle, { exact: true })).toHaveCount(0);
    await expect(pageA2.getByText("저장된 비교가 없습니다.")).toBeVisible({ timeout: 15_000 });

    await contextA2.close();
  });
});
