import type { Page } from "@playwright/test";

export async function installSignedOutAuthFixture(page: Page): Promise<void> {
  await page.route("**/api/auth/get-session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "null",
    });
  });
}

export async function installAccountVisualFixtures(page: Page): Promise<void> {
  await page.route("**/api/auth/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;

    if (pathname.endsWith("/get-session")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          session: {
            id: "session-current",
            token: "fixture-session-token",
            userId: "user-p22",
            expiresAt: "2026-10-25T00:00:00.000Z",
            createdAt: "2026-09-25T00:00:00.000Z",
            updatedAt: "2026-09-25T00:00:00.000Z",
          },
          user: {
            id: "user-p22",
            name: "P22 Audit User",
            email: "p22-audit@local.test",
            emailVerified: true,
            role: "user",
            twoFactorEnabled: false,
            createdAt: "2026-09-20T00:00:00.000Z",
            updatedAt: "2026-09-25T00:00:00.000Z",
          },
        }),
      });
      return;
    }

    if (pathname.endsWith("/token")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: "fixture-service-token" }),
      });
      return;
    }

    if (pathname.endsWith("/list-sessions")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "session-current",
            token: "fixture-session-token",
            userId: "user-p22",
            userAgent: "Chrome P22 Audit",
            ipAddress: "127.0.0.1",
            expiresAt: "2026-10-25T00:00:00.000Z",
            createdAt: "2026-09-25T00:00:00.000Z",
            updatedAt: "2026-09-25T00:00:00.000Z",
          },
          {
            id: "session-other",
            token: "fixture-other-token",
            userId: "user-p22",
            userAgent: "Other Browser",
            ipAddress: "127.0.0.2",
            expiresAt: "2026-10-20T00:00:00.000Z",
            createdAt: "2026-09-24T00:00:00.000Z",
            updatedAt: "2026-09-24T00:00:00.000Z",
          },
        ]),
      });
      return;
    }

    if (pathname.endsWith("/list-accounts")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "account-google",
            providerId: "google",
            accountId: "google-p22",
            userId: "user-p22",
            createdAt: "2026-09-20T00:00:00.000Z",
            updatedAt: "2026-09-20T00:00:00.000Z",
          },
        ]),
      });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "P22 auth visual fixture route not found", pathname }),
    });
  });

  await page.route("**/api/v1/me/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;

    if (pathname.endsWith("/preferences")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          theme_mode: "system",
          default_player: {
            platform: "steam",
            account_id: "account.p22-default",
            player_name: "Latex_Stocking",
          },
        }),
      });
      return;
    }

    if (pathname.endsWith("/favorites")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              platform: "steam",
              account_id: "account.favorite",
              player_name: "WiskyNINJA",
              created_at: "2026-09-24T00:00:00Z",
            },
          ],
        }),
      });
      return;
    }

    if (pathname.endsWith("/history")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              platform: "steam",
              account_id: "account.history",
              player_name: "Latex_Stocking",
              last_searched_at: "2026-09-25T00:00:00Z",
              search_count: 8,
            },
          ],
        }),
      });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ detail: "P22 account visual fixture route not found", pathname }),
    });
  });
}
