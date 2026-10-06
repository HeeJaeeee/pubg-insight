import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildAccountPolicy,
  buildSocialProvidersConfig,
  readAuthConfig,
} from "../../src/auth/config";

const WEB_ROOT = join(__dirname, "..", "..");
const SERVER = join(WEB_ROOT, "src", "auth", "server.ts");

describe("Social provider and account linking policy", () => {
  it("enforces explicit-only linking, no different-email link, final-method protection, and token encryption", () => {
    const policy = buildAccountPolicy();

    expect(policy.encryptOAuthTokens).toBe(true);
    expect(policy.accountLinking).toEqual({
      enabled: true,
      disableImplicitLinking: true,
      allowDifferentEmails: false,
      allowUnlinkingAll: false,
      trustedProviders: ["google", "discord"],
    });
  });

  it("adds Kakao to trusted providers only when the Kakao server provider is enabled", () => {
    expect(buildAccountPolicy().accountLinking.trustedProviders).toEqual([
      "google",
      "discord",
    ]);
    expect(buildAccountPolicy(true).accountLinking.trustedProviders).toEqual([
      "google",
      "discord",
      "kakao",
    ]);
    expect(buildAccountPolicy(true).accountLinking.disableImplicitLinking).toBe(true);
  });

  it("configures Google and Discord with minimal scopes only when credentials are provided", () => {
    // When credentials are missing, providers are not enabled
    const emptyProviders = buildSocialProvidersConfig({});
    expect(emptyProviders.google).toBeUndefined();
    expect(emptyProviders.discord).toBeUndefined();

    // When credentials are present, providers are configured with minimal scopes
    const providers = buildSocialProvidersConfig({
      GOOGLE_CLIENT_ID: "google-client-id-123",
      GOOGLE_CLIENT_SECRET: "google-client-secret-456",
      DISCORD_CLIENT_ID: "discord-client-id-789",
      DISCORD_CLIENT_SECRET: "discord-client-secret-012",
    });

    expect(providers.google).toEqual({
      clientId: "google-client-id-123",
      clientSecret: "google-client-secret-456",
      scope: ["openid", "email", "profile"],
    });
    expect(providers.discord).toEqual({
      clientId: "discord-client-id-789",
      clientSecret: "discord-client-secret-012",
      scope: ["identify", "email"],
    });
  });

  it("pins production auth to the canonical pubginsight.com origin only", () => {
    const productionEnv = {
      APP_ENV: "production",
      BETTER_AUTH_URL: "https://pubginsight.com",
      BETTER_AUTH_SECRET: "test-secret-long-enough-for-auth",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://pubginsight.com",
      DATABASE_URL: "postgresql://localhost/test",
      REDIS_URL: "redis://localhost/0",
      BETTER_AUTH_JWT_ISSUER: "https://pubginsight.com",
      BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
    };

    expect(readAuthConfig(productionEnv).trustedOrigins).toEqual(["https://pubginsight.com"]);

    expect(() =>
      readAuthConfig({
        ...productionEnv,
        BETTER_AUTH_URL: "https://www.pubginsight.com",
        BETTER_AUTH_JWT_ISSUER: "https://www.pubginsight.com",
      }),
    ).toThrow(/canonical|pubginsight\.com/i);

    expect(() =>
      readAuthConfig({
        ...productionEnv,
        BETTER_AUTH_TRUSTED_ORIGINS: "https://pubginsight.com,https://www.pubginsight.com",
      }),
    ).toThrow(/trusted origin|canonical|pubginsight\.com/i);
  });

  it("fails closed for incomplete Kakao prerequisites but accepts a fully proven local provider config", () => {
    const base = {
      APP_ENV: "local",
      BETTER_AUTH_URL: "http://localhost:3000",
      BETTER_AUTH_SECRET: "test-secret-long-enough-for-auth",
      BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3000",
      DATABASE_URL: "postgresql://localhost/test",
      REDIS_URL: "redis://localhost/0",
      BETTER_AUTH_JWT_ISSUER: "http://localhost:3000",
      BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
    };

    expect(() =>
      readAuthConfig({
        ...base,
        KAKAO_ENABLED: "true",
        KAKAO_CLIENT_ID: "kakao-rest-api-key",
        KAKAO_CLIENT_SECRET: "kakao-client-secret",
      }),
    ).toThrow(/KAKAO_BIZ_APP_VERIFIED|prerequisite/i);

    const valid = readAuthConfig({
      ...base,
      KAKAO_ENABLED: "true",
      KAKAO_CLIENT_ID: "kakao-rest-api-key",
      KAKAO_CLIENT_SECRET: "kakao-client-secret",
      KAKAO_BIZ_APP_VERIFIED: "true",
      KAKAO_EMAIL_SCOPE_APPROVED: "true",
      KAKAO_LOGIN_ENABLED_CONFIRMED: "true",
      KAKAO_REDIRECT_URI_CONFIRMED: "true",
      KAKAO_PRIVACY_REQUIREMENTS_CONFIRMED: "true",
    });
    expect(valid.url).toBe("http://localhost:3000");

    const disabled = readAuthConfig({ ...base, KAKAO_ENABLED: "false" });
    expect(disabled.url).toBe("http://localhost:3000");
  });

  it("wires the Kakao generic OAuth provider into Better Auth without changing built-in Google/Discord providers", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).toContain("genericOAuth");
    expect(source).toContain("buildKakaoOAuthConfig");
    expect(source).toContain("buildSocialProvidersConfig");
    expect(source).toContain("const kakaoProvider = buildKakaoOAuthConfig(process.env)");
    expect(source).toContain("account: buildAccountPolicy(Boolean(kakaoProvider))");
    expect(source).toContain("genericOAuth({ config: [kakaoProvider] })");
  });

  it("enforces explicit linking invariants in linking helper", async () => {
    const {
      canUnlinkAccount,
      isImplicitLinkingAllowed,
      isProviderAllowedForLinking,
      validateSocialLinkingAttempt,
    } = await import("../../src/auth/linking");

    expect(isImplicitLinkingAllowed()).toBe(false);
    expect(isProviderAllowedForLinking("google")).toBe(true);
    expect(isProviderAllowedForLinking("discord")).toBe(true);
    expect(isProviderAllowedForLinking("kakao")).toBe(false);
    expect(isProviderAllowedForLinking("kakao", true)).toBe(true);
    expect(isProviderAllowedForLinking("github", true)).toBe(false);

    // Matching emails allowed
    expect(
      validateSocialLinkingAttempt("Player@test.com", "player@test.com"),
    ).toEqual({ allowed: true });

    // Different emails rejected
    expect(
      validateSocialLinkingAttempt("userA@test.com", "userB@test.com"),
    ).toEqual({
      allowed: false,
      reason: "DIFFERENT_EMAIL_LINKING_FORBIDDEN",
    });

    // Unlinking safeguards
    const accounts = [
      { id: "acc-1", providerId: "google", accountId: "g-123" },
      { id: "acc-2", providerId: "discord", accountId: "d-456" },
    ];

    // Allowed when multiple accounts exist
    expect(canUnlinkAccount(accounts, "acc-1", true)).toEqual({ allowed: true });
    expect(canUnlinkAccount(accounts, "acc-1", false)).toEqual({ allowed: true });

    // Blocked when unlinking the final method (no password and only 1 account)
    const singleAccount = [{ id: "acc-1", providerId: "google", accountId: "g-123" }];
    expect(canUnlinkAccount(singleAccount, "acc-1", false)).toEqual({
      allowed: false,
      reason: "CANNOT_UNLINK_FINAL_AUTHENTICATION_METHOD",
    });

    // Account not found
    expect(canUnlinkAccount(accounts, "acc-nonexistent", true)).toEqual({
      allowed: false,
      reason: "ACCOUNT_NOT_FOUND",
    });
  });
});
