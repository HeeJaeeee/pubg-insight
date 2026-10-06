import { expect, test } from "@playwright/test";
import {
  cleanPhase7Fixture,
  installApiProxy,
  seedPhase7Fixture,
} from "./support";

test.describe("Phase 7 Public Detailed Statistics & Comparison E2E", () => {
  test.beforeAll(() => seedPhase7Fixture());
  test.afterAll(() => cleanPhase7Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page, { expandWeapons: true });
  });

  test("proves primary -> dense -> provenance -> 2..4 comparison -> bounded recovery -> primary", async ({
    page,
  }) => {
    await page.goto("/players/steam/WiskyNINJA");
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();

    const denseEntry = page.getByRole("link", { name: "상세 통계", exact: true });
    await expect(denseEntry).toBeVisible();
    await denseEntry.click();
    await page.waitForURL("**/players/steam/WiskyNINJA/statistics");

    await expect(
      page.getByRole("heading", { name: "상세 통계", exact: true })
    ).toBeVisible();

    // Methodology lives behind the progressive disclosure (current semantics):
    // the detail region is hidden until the user expands it, and it carries
    // human-facing labels rather than raw parser/metric version copy.
    await expect(
      page.getByRole("region", { name: "분석 기준 상세" })
    ).toHaveCount(0);
    await page.getByText("분석 기준", { exact: true }).click();
    const provenance = page.getByRole("region", { name: "분석 기준 상세" });
    await expect(provenance).toBeVisible();
    await expect(provenance).toContainText(/분석 경기/);
    await expect(provenance).toContainText(/분석 구간/);
    expect(await page.content()).not.toContain("parser 1.0.0 · metric 1.0.0");

    await expect(page.getByRole("img", { name: "최근 경기 배치 추이" })).toBeVisible();
    await expect(page.getByRole("table", { name: "최근 경기 배치 데이터" })).toBeVisible();

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    await expect(weaponTable).toBeVisible();
    const attachmentRegion = page.getByRole("region", { name: /파츠 상세 통계$/ });
    await expect(attachmentRegion).toBeVisible();

    const addButtons = weaponTable.getByRole("button", { name: /비교에 추가$/ });
    expect(await addButtons.count()).toBeGreaterThanOrEqual(5);

    await addButtons.first().click();
    await expect(page.getByText("같은 종류의 항목을 한 개 더 선택하면 비교표가 표시됩니다.")).toBeVisible();

    await addButtons.first().click();
    const comparisonTable = page.getByRole("table", { name: "무기 비교" });
    await expect(comparisonTable).toBeVisible();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(3);

    await addButtons.first().click();
    await addButtons.first().click();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(5);

    await addButtons.first().click();
    await expect(page.getByText("비교는 최대 4개까지 선택할 수 있습니다.")).toBeVisible();
    await expect(comparisonTable.getByRole("columnheader")).toHaveCount(5);

    const attachmentCompare = attachmentRegion.getByRole("button", {
      name: /비교에 추가$/,
    }).first();
    await expect(attachmentCompare).toBeVisible();
    await attachmentCompare.click();
    await expect(
      page.getByText("같은 플레이어의 같은 분석 종류만 비교할 수 있습니다.")
    ).toBeVisible();
    await expect(comparisonTable).toBeVisible();

    await page.getByRole("link", { name: "기본 분석으로 돌아가기" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA");
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
  });

  test("keeps public dense statistics and comparison available while signed out", async ({
    page,
  }) => {
    await page.goto("/players/steam/WiskyNINJA/statistics");

    const weaponTable = page.getByRole("table", { name: "무기 상세 통계" });
    const addButtons = weaponTable.getByRole("button", { name: /비교에 추가$/ });
    await addButtons.first().click();
    await addButtons.first().click();

    await expect(page.getByRole("table", { name: "무기 비교" })).toBeVisible();
    await expect(page.getByText(/비교는 로그인 없이 사용할 수 있습니다/)).toBeVisible();
    await expect(page.getByText(/저장하려면 로그인/)).toBeVisible();
    await expect(page.getByRole("button", { name: "비교 저장" })).toHaveCount(0);
  });
});
