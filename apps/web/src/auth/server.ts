import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins/admin";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { jwt } from "better-auth/plugins/jwt";
import { twoFactor } from "better-auth/plugins/two-factor";

import {
  AppAccountCleanup,
  registerAppAccountDatabaseCleanup,
} from "@/auth/account-lifecycle";
import { buildAdminPluginOptions } from "@/auth/admin";
import { banNotice } from "@/auth/ban-notice";
import { beforeUserCreate, beforeUserUpdate, CONSENT_USER_FIELDS } from "@/auth/consent";
import {
  buildAccountPolicy,
  buildJwtPluginOptions,
  buildRateLimitPolicy,
  buildSessionCookiePolicy,
  buildSocialProvidersConfig,
  readAuthConfig,
} from "@/auth/config";
import { getAuthDatabase } from "@/auth/database";
import { buildKakaoOAuthConfig } from "@/auth/kakao";
import { createAuthMailProvider } from "@/auth/mail";
import { getSecondaryStorage } from "@/auth/redis";
import { buildTwoFactorPluginOptions } from "@/auth/two-factor";

/**
 * Lazy construction keeps Next build-time module evaluation from requiring
 * runtime secrets while every request still validates the complete config.
 * Database ownership/migration is added in P3-01-04 through Better Auth.
 */
export function getAuth() {
  registerAppAccountDatabaseCleanup();
  const config = readAuthConfig();
  const kakaoProvider = buildKakaoOAuthConfig(process.env);
  return betterAuth({
    baseURL: config.url,
    secret: config.secret,
    database: getAuthDatabase(),
    secondaryStorage: getSecondaryStorage(config.redisUrl),
    rateLimit: buildRateLimitPolicy(),
    trustedOrigins: config.trustedOrigins,
    advanced: buildSessionCookiePolicy(config.environment),
    account: buildAccountPolicy(Boolean(kakaoProvider)),
    socialProviders: buildSocialProvidersConfig(process.env),
    databaseHooks: {
      user: {
        create: { before: (user, ctx) => beforeUserCreate(user, ctx) },
        update: { before: (user) => beforeUserUpdate(user) },
        // Every account deletion (self-service or administrator removal) also removes the
        // member's app.* data (favorites, preferences, history, saved comparisons). Idempotent.
        delete: {
          before: async (user) => {
            await AppAccountCleanup.request(user.id);
          },
        },
      },
    },
    user: {
      additionalFields: CONSENT_USER_FIELDS,
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await AppAccountCleanup.request(user.id);
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const mail = await createAuthMailProvider();
        const result = await mail.send({
          to: user.email,
          subject: "[PUBG Insight] 비밀번호 재설정 안내",
          text:
            `PUBG Insight 비밀번호 재설정을 요청하셨습니다.\n\n아래 링크에서 1시간 안에 새 비밀번호를 설정하세요.\n${url}\n\n` +
            "요청하지 않았다면 이 메일을 무시하세요. 비밀번호는 바뀌지 않습니다.",
        });
        if (!result.ok) throw new Error("Password reset delivery failed");
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        const mail = await createAuthMailProvider();
        const result = await mail.send({
          to: user.email,
          subject: "[PUBG Insight] 이메일 인증 안내",
          text:
            `PUBG Insight 가입을 완료하려면 아래 링크를 눌러 이메일을 인증하세요.\n${url}\n\n` +
            "가입하지 않았다면 이 메일을 무시하세요.",
        });
        if (!result.ok) throw new Error("Verification delivery failed");
      },
    },
    plugins: [
      // must stay ahead of admin(): its hook refuses a banned sign-in first, with the reason/end date
      banNotice(config.secret),
      ...(kakaoProvider ? [genericOAuth({ config: [kakaoProvider] })] : []),
      haveIBeenPwned({ enabled: process.env.HIBP_ENABLED !== "false" }),
      jwt(buildJwtPluginOptions({ issuer: config.jwtIssuer, audience: config.jwtAudience })),
      twoFactor(buildTwoFactorPluginOptions()),
      admin(buildAdminPluginOptions(config.environment)),
    ],
  });
}

// The pinned `auth@1.7.3` CLI discovers this named export for migration and
// schema generation. Request handlers use getAuth() so runtime configuration
// remains explicit and testable.
export const auth = process.env.BETTER_AUTH_URL ? getAuth() : undefined;
