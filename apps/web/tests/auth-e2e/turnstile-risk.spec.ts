import { expect, test } from "@playwright/test";

test("shows Turnstile only after server challenge and sends the solved token in a header", async ({ page }) => {
  const solvedToken = "[REDACTED_SECRET]";
  let signInRequests = 0;
  let solvedHeader: string | null = null;

  await page.addInitScript((token) => {
    (window as unknown as {
      turnstile: {
        render: (
          element: HTMLElement,
          options: { callback: (value: string) => void },
        ) => string;
        remove: (widgetId: string) => void;
      };
    }).turnstile = {
      render: (element, options) => {
        element.textContent = "Turnstile fixture challenge";
        options.callback(token);
        return "phase10-browser-widget";
      },
      remove: () => undefined,
    };
  }, solvedToken);

  await page.route("**/api/auth/sign-in/email", async (route) => {
    signInRequests += 1;
    const request = route.request();

    if (signInRequests <= 4) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: "Invalid credentials",
        }),
      });
      return;
    }

    if (signInRequests === 5) {
      await route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({
          code: "TURNSTILE_REQUIRED",
          message: "Security verification is required.",
        }),
      });
      return;
    }

    solvedHeader = request.headers()["x-turnstile-token"] ?? null;
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid credentials",
      }),
    });
  });

  await page.goto("/login");
  await expect(page.getByTestId("turnstile-challenge")).toHaveCount(0);

  await page.getByLabel(/이메일/i).fill("turnstile-browser@local.pubg-insight.test");
  await page.getByLabel(/비밀번호/i).fill("[REDACTED_SECRET]");

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page.getByText("이메일 또는 비밀번호가 올바르지 않습니다.")).toBeVisible();
  }

  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page.getByTestId("turnstile-challenge")).toBeVisible();
  await expect(page.getByText(/보안 인증을 완료한 뒤 다시 시도해 주세요/)).toBeVisible();

  await page.getByRole("button", { name: "로그인" }).click();
  await expect.poll(() => solvedHeader).toBe(solvedToken);
});
