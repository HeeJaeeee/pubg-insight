import { expect, test } from "@playwright/test";

const APP_ORIGIN = "http://127.0.0.1:3410";

const providers = [
  {
    id: "google",
    button: "Google로 계속하기",
    clientId: "fixture-google-client-id",
    secret: "fixture-google-client-secret",
    authorizeHost: "accounts.google.com",
    requiredScopes: ["openid", "email", "profile"],
  },
  {
    id: "discord",
    button: "Discord로 계속하기",
    clientId: "fixture-discord-client-id",
    secret: "fixture-discord-client-secret",
    authorizeHost: "discord.com",
    requiredScopes: ["identify", "email"],
  },
] as const;

test.describe("P27 controlled Google/Discord OAuth recertification", () => {
  for (const provider of providers) {
    test(provider.id + " authorization start uses the canonical callback and never exposes the secret", async ({
      page,
    }) => {
      await page.route("https://" + provider.authorizeHost + "/**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><title>" + provider.id + " OAuth fixture</title>",
        });
      });

      await page.goto("/login");
      const action = page.getByRole("button", { name: provider.button });
      await expect(action).toBeVisible();

      const authorizationRequest = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return url.hostname === provider.authorizeHost && url.searchParams.get("client_id") === provider.clientId;
      });

      await action.click();
      const request = await authorizationRequest;
      const authorizationUrl = new URL(request.url());

      expect(authorizationUrl.searchParams.get("response_type")).toBe("code");
      expect(authorizationUrl.searchParams.get("client_id")).toBe(provider.clientId);
      expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
        APP_ORIGIN + "/api/auth/callback/" + provider.id,
      );
      expect(authorizationUrl.searchParams.get("state")).toBeTruthy();

      const scope = authorizationUrl.searchParams.get("scope") ?? "";
      for (const requiredScope of provider.requiredScopes) {
        expect(scope.split(/[ ,]+/)).toContain(requiredScope);
      }

      expect(authorizationUrl.searchParams.has("client_secret")).toBe(false);
      expect(request.url()).not.toContain(provider.secret);
    });

    test(provider.id + " callback boundary rejects an invalid state without leaking provider credentials", async ({
      page,
    }) => {
      const response = await page.request.get(
        APP_ORIGIN + "/api/auth/callback/" + provider.id + "?code=fixture-invalid-code&state=fixture-invalid-state",
        { maxRedirects: 0 },
      );

      expect(response.status()).toBeGreaterThanOrEqual(300);
      expect(response.status()).toBeLessThan(500);

      const material = JSON.stringify(response.headers()) + "\n" + (await response.text());
      expect(material).not.toContain(provider.secret);
      expect(material).not.toContain(provider.clientId);
    });
  }
});
