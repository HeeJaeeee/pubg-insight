import { expect, test } from "@playwright/test";
import { execSync } from "node:child_process";
import path from "node:path";

test.describe("Phase 5 Production Vertical Slice Browser E2E", () => {
  test.beforeAll(() => {
    // Seed deterministic fixture data into PostgreSQL before running browser suite
    const backendDir = path.resolve(__dirname, "../../../../backend");
    execSync("uv run python -m tests.test_phase5_vertical_slice", {
      cwd: backendDir,
      env: {
        ...process.env,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
      },
      stdio: "pipe",
    });
  });

  test.afterAll(() => {
    // Clean deterministic fixture data from PostgreSQL after running browser suite
    const backendDir = path.resolve(__dirname, "../../../../backend");
    execSync("uv run python -m tests.test_phase5_vertical_slice --clean", {
      cwd: backendDir,
      env: {
        ...process.env,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
      },
      stdio: "pipe",
    });
  });

  test.beforeEach(async ({ page }) => {
    // Proxy browser-side /api/v1 requests directly to real FastAPI test server on 58000
    await page.route("**/api/v1/**", async (route) => {
      if (page.isClosed()) return;
      const req = route.request();
      const url = new URL(req.url());
      const targetUrl = `http://127.0.0.1:58000${url.pathname}${url.search}`;
      try {
        const response = await route.fetch({
          url: targetUrl,
          method: req.method(),
          headers: req.headers(),
          postData: req.postData() ?? undefined,
        });
        if (!page.isClosed()) {
          await route.fulfill({ response });
        }
      } catch {
        // Ignore expected cancellation after test completion
      }
    });
  });

  test("proves complete Player Search -> Match -> Weapon -> Attachment -> Provenance flow with real API data", async ({
    page,
  }) => {
    // 1. Open home page
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "PUBG Insight" })).toBeVisible();

    // 2. Search form: select steam platform and enter WiskyNINJA
    const platformSelect = page.getByRole("combobox", { name: "플랫폼" });
    await expect(platformSelect).toBeVisible();
    await platformSelect.selectOption("steam");

    const playerInput = page.getByRole("textbox", { name: "플레이어 닉네임" });
    await expect(playerInput).toBeVisible();
    await playerInput.fill("WiskyNINJA");

    const searchButton = page.getByRole("button", { name: "검색" });
    await expect(searchButton).toBeVisible();
    await searchButton.click();

    // 3. Lands on /players/steam/WiskyNINJA
    await page.waitForURL("**/players/steam/WiskyNINJA");

    // 4. Verify PlayerIdentityHeader
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
    await expect(page.getByLabel("플랫폼 steam")).toBeVisible();

    // 5. Verify truthful partial serving state in current human-facing copy
    // (raw "(partial)" tokens are not normal user-facing copy per UX-08).
    await expect(
      page.getByText(/일부 경기 기록을 제외하고 분석했습니다\./).first()
    ).toBeVisible();
    expect(await page.content()).not.toContain("(partial)");

    // 6. Verify current Season -> Ranked -> Lifetime summaries are normalized and visible.
    const seasonSummary = page.getByRole("region", { name: "현재 시즌 요약" });
    await expect(seasonSummary).toBeVisible();
    await expect(seasonSummary).toContainText("스쿼드 1인칭");
    await expect(seasonSummary).toContainText("100경기");
    await expect(seasonSummary).toContainText("8승");
    await expect(seasonSummary).toContainText("90킬");

    const rankedSummary = page.getByRole("region", { name: "랭크 요약" });
    await expect(rankedSummary).toBeVisible();
    await expect(rankedSummary).toContainText("Platinum-3");
    await expect(rankedSummary).toContainText("50경기");
    await expect(rankedSummary).toContainText("120킬");

    const lifetimeSummary = page.getByRole("region", { name: "누적 요약" });
    await expect(lifetimeSummary).toBeVisible();
    await expect(lifetimeSummary).toContainText("스쿼드 1인칭");
    await expect(lifetimeSummary).toContainText("평균 대미지125");

    // 7. Verify RecentMatchRail shows matches and navigates to Match Detail
    const matchSection = page.locator("section[aria-label='최근 경기']");
    await expect(matchSection).toBeVisible();
    const matchLinks = matchSection.getByRole("link");
    await expect(matchLinks.first()).toBeVisible();

    // Select canonical match -> refresh-safe Player-scoped Match route (P25)
    await matchLinks.first().click();
    await page.waitForURL("**/players/steam/WiskyNINJA/matches/*");
    await expect(
      page.getByRole("link", { name: "플레이어로 돌아가기" })
    ).toBeVisible();
    expect(await page.content()).not.toContain("MATCH_NOT_FOUND");

    // Return to Player and verify current weapon insight entry
    await page.getByRole("link", { name: "플레이어로 돌아가기" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA");

    // 7b. Verify current weapon insight + dense statistics entry
    await expect(
      page.locator("section[aria-label='무기 인사이트']")
    ).toBeVisible();
    await expect(
      page.getByRole("toolbar", { name: "무기 선택" })
    ).toBeVisible();
    await page.getByRole("link", { name: "상세 통계 보기" }).click();
    await page.waitForURL("**/players/steam/WiskyNINJA/statistics");

    // 8. Verify current Dense layer: weapon/attachment tables + disclosure
    await expect(
      page.getByRole("table", { name: "무기 상세 통계" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /파츠 상세 통계$/ })
    ).toBeVisible();

    // 9. Verify methodology lives behind the progressive disclosure
    await expect(
      page.getByRole("region", { name: "분석 기준 상세" })
    ).toHaveCount(0);
    await page.getByText("분석 기준", { exact: true }).click();
    const provenance = page.getByRole("region", { name: "분석 기준 상세" });
    await expect(provenance).toBeVisible();
    await expect(provenance).toContainText(/분석 경기/);
    await expect(provenance).toContainText(/분석 구간/);
    expect(await page.content()).not.toContain("parser 1.0.0 · metric 1.0.0");

    // 10. Anti-placeholder verification: no fake representative data
    const pageContent = await page.content();
    expect(pageContent).not.toContain("RepresentativePlayer");
    expect(pageContent).not.toContain("REPRESENTATIVE_WEAPONS");
    expect(pageContent).not.toContain("REPRESENTATIVE_ATTACHMENTS");
    expect(pageContent).not.toContain("Representative User");
  });

  test("proves repeated search and navigation is idempotent without UI degradation", async ({
    page,
  }) => {
    // Navigate directly to result page
    await page.goto("/players/steam/WiskyNINJA");

    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
    await expect(
      page.getByRole("toolbar", { name: "무기 선택" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "상세 통계 보기" })
    ).toBeVisible();

    // Refresh page
    await page.reload();

    // Verify all UI elements remain intact
    await expect(page.getByRole("heading", { name: "WiskyNINJA" })).toBeVisible();
    await expect(
      page.getByRole("toolbar", { name: "무기 선택" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "상세 통계 보기" })
    ).toBeVisible();
    expect(await page.content()).not.toContain("parser 1.0.0 · metric 1.0.0");
  });

  test("displays truthful not-found alert for unrecorded players", async ({ page }) => {
    await page.goto("/players/steam/UnknownNonexistentPlayer99999");

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(
      alert.getByRole("heading", { name: "플레이어를 찾을 수 없습니다" })
    ).toBeVisible();
    const message = alert.locator("p").first();
    await expect(message).toBeVisible();
    await expect(message).not.toContainText("PLAYER_NOT_FOUND");
    expect(await page.content()).not.toContain("PLAYER_NOT_FOUND");

    const retryBtn = alert.getByRole("button", { name: "다시 검색" });
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();

    await expect(page).toHaveURL("/");
  });
});
