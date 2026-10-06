import { expect, test } from "@playwright/test";

test.describe("Phase 6 Core Errors and Recovery Browser E2E", () => {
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
        // Ignore expected cancellation
      }
    });
  });

  test("form validation error preserves entered state and exposes accessible alert", async ({ page }) => {
    await page.goto("/");

    const submitBtn = page.getByRole("button", { name: "검색" });
    await submitBtn.click();

    const alert = page.locator("#search-nickname-error");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("플레이어 닉네임을 입력해 주세요.");

    const input = page.getByRole("textbox", { name: "플레이어 닉네임" });
    await expect(input).toHaveAttribute("aria-invalid", "true");
  });

  test("not-found player displays truthful error and actionable recovery button", async ({ page }) => {
    await page.goto("/players/steam/GhostPlayerNeverPlayedEver999");

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(
      alert.getByRole("heading", { name: "플레이어를 찾을 수 없습니다" })
    ).toBeVisible();
    // Raw error codes are not normal user-facing copy (UX-08): the human
    // message is shown while PLAYER_NOT_FOUND stays out of the document.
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
