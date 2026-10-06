import { expect, test } from "@playwright/test";
import {
  cleanPhase7Fixture,
  installApiProxy,
  seedPhase7Fixture,
} from "./support";

test.describe("P28 Attachment Comparison Browser Recertification (R01 -> DEN-06)", () => {
  test.beforeAll(() => seedPhase7Fixture());
  test.afterAll(() => cleanPhase7Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page, { expandWeapons: true, expandAttachments: true });
  });

  test("proves 2..4-operand attachment comparison under one parent weapon and truthful parent-switch clearing", async ({
    page,
  }) => {
    await page.goto("/players/steam/WiskyNINJA/statistics");

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    await expect(weaponTable).toBeVisible();

    const attachmentHeading = page.getByRole("heading", {
      name: /파츠 상세 통계$/,
    });
    await expect(attachmentHeading).toBeVisible();
    const parentWeaponName = (await attachmentHeading.textContent())?.replace(
      / 파츠 상세 통계$/,
      "",
    );

    const attachmentSection = page.locator("section", {
      has: attachmentHeading,
    });
    const addButtons = attachmentSection.getByRole("button", {
      name: /비교에 추가$/,
    });
    expect(await addButtons.count()).toBeGreaterThanOrEqual(4);

    await addButtons.nth(0).click();
    await expect(
      page.getByText("같은 종류의 항목을 한 개 더 선택하면 비교표가 표시됩니다.")
    ).toBeVisible();

    await addButtons.nth(0).click();
    const comparisonTable = page.getByRole("table", { name: "파츠 비교" });
    await expect(comparisonTable).toBeVisible();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(3);

    await addButtons.nth(0).click();
    await addButtons.nth(0).click();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(5);

    const firstOperandName = await attachmentSection
      .getByRole("button", { name: /비교 선택 해제$/ })
      .first()
      .getAttribute("aria-label");

    const otherWeaponButtons = weaponTable.getByRole("button", {
      name: /파츠 보기$/,
    });
    const otherCount = await otherWeaponButtons.count();
    expect(otherCount).toBeGreaterThanOrEqual(2);
    const otherLabels: string[] = [];
    for (let i = 0; i < otherCount; i += 1) {
      otherLabels.push(
        (await otherWeaponButtons.nth(i).getAttribute("aria-label")) ?? ""
      );
    }
    const switchIndex = otherLabels.findIndex(
      (label) =>
        parentWeaponName !== undefined &&
        parentWeaponName.length > 0 &&
        !label.startsWith(parentWeaponName)
    );
    expect(switchIndex).toBeGreaterThanOrEqual(0);
    await otherWeaponButtons.nth(switchIndex).click();

    await expect(
      page.getByRole("table", { name: "파츠 비교" })
    ).toHaveCount(0);
    await expect(
      page.getByText("같은 종류의 항목을 한 개 더 선택하면 비교표가 표시됩니다.")
    ).toHaveCount(0);
    expect(firstOperandName).toBeTruthy();

    await page.reload();
    await expect(weaponTable).toBeVisible();
    await expect(
      page.getByRole("table", { name: "파츠 비교" })
    ).toHaveCount(0);
  });
});
