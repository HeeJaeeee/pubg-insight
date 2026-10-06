import { expect, test } from "@playwright/test";
import {
  cleanPhase7Fixture,
  installApiProxy,
  seedPhase7Fixture,
} from "./support";

test.describe("P28 Incompatible Comparison Negative Proof (R02 -> DEN-07)", () => {
  test.beforeAll(() => seedPhase7Fixture());
  test.afterAll(() => cleanPhase7Fixture());

  test("blocks mixed-kind operands with human-facing copy", async ({
    page,
  }) => {
    await installApiProxy(page, { expandWeapons: true });
    await page.goto("/players/steam/WiskyNINJA/statistics");

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    await expect(weaponTable).toBeVisible();

    await weaponTable
      .getByRole("button", { name: /비교에 추가$/ })
      .first()
      .click();

    const attachmentSection = page.locator("section", {
      has: page.getByRole("heading", { name: /파츠 상세 통계$/ }),
    });
    await attachmentSection
      .getByRole("button", { name: /비교에 추가$/ })
      .first()
      .click();

    await expect(
      page.getByText("같은 플레이어의 같은 분석 종류만 비교할 수 있습니다.")
    ).toBeVisible();
    await expect(
      page.getByRole("table", { name: "파츠 비교" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("table", { name: "무기 비교" })
    ).toHaveCount(0);
  });

  test("blocks a fifth operand with human-facing copy", async ({ page }) => {
    await installApiProxy(page, { expandWeapons: true });
    await page.goto("/players/steam/WiskyNINJA/statistics");

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    await expect(weaponTable).toBeVisible();
    const addButtons = weaponTable.getByRole("button", {
      name: /비교에 추가$/,
    });
    expect(await addButtons.count()).toBeGreaterThanOrEqual(5);

    await addButtons.nth(0).click();
    await addButtons.nth(0).click();
    const comparisonTable = page.getByRole("table", { name: "무기 비교" });
    await expect(comparisonTable).toBeVisible();
    await addButtons.nth(0).click();
    await addButtons.nth(0).click();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(5);

    await addButtons.nth(0).click();
    await expect(
      page.getByText("비교는 최대 4개까지 선택할 수 있습니다.")
    ).toBeVisible();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(5);
  });

  test("blocks metric-version mismatch without leaking the divergent version", async ({
    page,
  }) => {
    await installApiProxy(page, {
      expandWeapons: true,
      tamperSecondWeaponMetricVersion: "9.9.9",
    });
    await page.goto("/players/steam/WiskyNINJA/statistics");

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    await expect(weaponTable).toBeVisible();
    const addButtons = weaponTable.getByRole("button", {
      name: /비교에 추가$/,
    });
    expect(await addButtons.count()).toBeGreaterThanOrEqual(2);

    await addButtons.nth(0).click();
    await addButtons.nth(0).click();

    await expect(
      page.getByText("분석 정의 버전이 다른 항목은 비교할 수 없습니다.")
    ).toBeVisible();
    await expect(page.getByText("9.9.9")).toHaveCount(0);
    await expect(
      page.getByRole("table", { name: "무기 비교" })
    ).toHaveCount(0);
  });
});
