import { describe, expect, it } from "vitest";

import {
  KAKAO_PRODUCTION_REDIRECT_URI,
  buildKakaoOAuthConfig,
  mapKakaoProfileToUser,
  resolveKakaoAccountSubject,
} from "../../src/auth/kakao";

const readyEnv = {
  KAKAO_ENABLED: "true",
  KAKAO_CLIENT_ID: "kakao-rest-api-key",
  KAKAO_CLIENT_SECRET: "kakao-client-secret",
  KAKAO_BIZ_APP_VERIFIED: "true",
  KAKAO_EMAIL_SCOPE_APPROVED: "true",
  KAKAO_LOGIN_ENABLED_CONFIRMED: "true",
  KAKAO_REDIRECT_URI_CONFIRMED: "true",
  KAKAO_PRIVACY_REQUIREMENTS_CONFIRMED: "true",
} as const;

describe("Kakao OAuth provider contract", () => {
  it("is disabled by default and when explicitly disabled", () => {
    expect(buildKakaoOAuthConfig({})).toBeUndefined();
    expect(buildKakaoOAuthConfig({ KAKAO_ENABLED: "false" })).toBeUndefined();
  });

  it.each([
    "KAKAO_CLIENT_ID",
    "KAKAO_CLIENT_SECRET",
    "KAKAO_BIZ_APP_VERIFIED",
    "KAKAO_EMAIL_SCOPE_APPROVED",
    "KAKAO_LOGIN_ENABLED_CONFIRMED",
    "KAKAO_REDIRECT_URI_CONFIRMED",
    "KAKAO_PRIVACY_REQUIREMENTS_CONFIRMED",
  ] as const)("fails closed when enabled but %s is missing or unproven", (key) => {
    const env = { ...readyEnv, [key]: undefined };
    expect(() => buildKakaoOAuthConfig(env)).toThrow(new RegExp(key, "i"));
  });

  it("pins official Kakao endpoints, minimal email scope, PKCE and verified-email session gating", () => {
    const provider = buildKakaoOAuthConfig(readyEnv);

    expect(provider).toMatchObject({
      providerId: "kakao",
      name: "Kakao",
      authorizationUrl: "https://kauth.kakao.com/oauth/authorize",
      tokenUrl: "https://kauth.kakao.com/oauth/token",
      userInfoUrl: "https://kapi.kakao.com/v2/user/me",
      clientId: "kakao-rest-api-key",
      clientSecret: "kakao-client-secret",
      scopes: ["account_email"],
      pkce: true,
      authentication: "post",
      requireEmailVerification: true,
    });
    expect(KAKAO_PRODUCTION_REDIRECT_URI).toBe(
      "https://pubginsight.com/api/auth/callback/kakao",
    );
  });

  it("uses Kakao service-user id as the stable provider account subject", () => {
    expect(resolveKakaoAccountSubject({ id: 123456789 })).toBe("123456789");
    expect(resolveKakaoAccountSubject({ id: "987654321" })).toBe("987654321");
    expect(() => resolveKakaoAccountSubject({})).toThrow(/service user id|subject/i);
    expect(() => resolveKakaoAccountSubject({ id: "" })).toThrow(/service user id|subject/i);
  });

  it("maps only provider-supplied Kakao identity fields and marks valid verified email as verified", () => {
    expect(
      mapKakaoProfileToUser({
        id: 123,
        kakao_account: {
          email: "player@example.com",
          is_email_valid: true,
          is_email_verified: true,
          profile: {
            nickname: "Player",
            profile_image_url: "https://example.invalid/profile.png",
          },
        },
      }),
    ).toEqual({
      email: "player@example.com",
      emailVerified: true,
      name: "Player",
      image: "https://example.invalid/profile.png",
    });
  });

  it("does not fabricate nickname/image and reports unverified Kakao email truthfully", () => {
    expect(
      mapKakaoProfileToUser({
        id: 123,
        kakao_account: {
          email: "player@example.com",
          is_email_valid: true,
          is_email_verified: false,
        },
      }),
    ).toEqual({
      email: "player@example.com",
      emailVerified: false,
    });
  });

  it("fails closed when account_email is unavailable even if Kakao reports additional consent is needed", () => {
    expect(() =>
      mapKakaoProfileToUser({
        id: 123,
        kakao_account: {
          email_needs_agreement: true,
        },
      }),
    ).toThrow(/account_email|email/i);

    expect(() =>
      mapKakaoProfileToUser({
        id: 123,
        kakao_account: {
          email: "   ",
        },
      }),
    ).toThrow(/account_email|email/i);
  });
});
