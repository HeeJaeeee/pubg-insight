import type { GenericOAuthConfig } from "better-auth/plugins/generic-oauth";

type EnvInput = NodeJS.ProcessEnv | Record<string, string | undefined>;

type KakaoAccount = {
  email?: unknown;
  is_email_valid?: unknown;
  is_email_verified?: unknown;
  email_needs_agreement?: unknown;
  profile?: unknown;
};

export type KakaoProfile = {
  id?: string | number | null;
  kakao_account?: unknown;
  [key: string]: unknown;
};

export const KAKAO_PRODUCTION_REDIRECT_URI =
  "https://pubginsight.com/api/auth/callback/kakao";

const KAKAO_AUTHORIZATION_URL = "https://kauth.kakao.com/oauth/authorize";
const KAKAO_TOKEN_URL = "https://kauth.kakao.com/oauth/token";
const KAKAO_USER_INFO_URL = "https://kapi.kakao.com/v2/user/me";

const KAKAO_PROOF_FLAGS = [
  "KAKAO_BIZ_APP_VERIFIED",
  "KAKAO_EMAIL_SCOPE_APPROVED",
  "KAKAO_LOGIN_ENABLED_CONFIRMED",
  "KAKAO_REDIRECT_URI_CONFIRMED",
  "KAKAO_PRIVACY_REQUIREMENTS_CONFIRMED",
] as const;

function required(env: EnvInput, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error("Missing required Kakao OAuth environment variable: " + name);
  }
  return value;
}

function requireTrue(env: EnvInput, name: (typeof KAKAO_PROOF_FLAGS)[number]): void {
  if (env[name]?.trim() !== "true") {
    throw new Error("Kakao OAuth prerequisite is not proven: " + name);
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function readKakaoAccount(profile: KakaoProfile): KakaoAccount {
  return (asRecord(profile.kakao_account) ?? {}) as KakaoAccount;
}

export function resolveKakaoAccountSubject(profile: KakaoProfile): string {
  const id = profile.id;
  if (typeof id === "number" && Number.isFinite(id)) return String(id);
  if (typeof id === "string" && id.trim()) return id.trim();
  throw new Error("Kakao service user id is required for the provider account subject");
}

export function mapKakaoProfileToUser(profile: KakaoProfile): {
  email: string;
  emailVerified: boolean;
  name?: string;
  image?: string;
} {
  const account = readKakaoAccount(profile);
  const email = asNonEmptyString(account.email);
  if (!email) {
    throw new Error("Kakao account_email is required for authentication");
  }

  const mapped: {
    email: string;
    emailVerified: boolean;
    name?: string;
    image?: string;
  } = {
    email,
    emailVerified:
      account.is_email_valid === true && account.is_email_verified === true,
  };

  const profileInfo = asRecord(account.profile);
  const nickname = asNonEmptyString(profileInfo?.nickname);
  const image = asNonEmptyString(profileInfo?.profile_image_url);

  if (nickname) mapped.name = nickname;
  if (image) mapped.image = image;

  return mapped;
}

export function buildKakaoOAuthConfig(
  env: EnvInput = process.env,
): GenericOAuthConfig<"kakao"> | undefined {
  if (env.KAKAO_ENABLED?.trim() !== "true") return undefined;

  for (const flag of KAKAO_PROOF_FLAGS) requireTrue(env, flag);

  const clientId = required(env, "KAKAO_CLIENT_ID");
  const clientSecret = required(env, "KAKAO_CLIENT_SECRET");

  return {
    providerId: "kakao",
    name: "Kakao",
    authorizationUrl: KAKAO_AUTHORIZATION_URL,
    tokenUrl: KAKAO_TOKEN_URL,
    userInfoUrl: KAKAO_USER_INFO_URL,
    clientId,
    clientSecret,
    scopes: ["account_email"],
    pkce: true,
    authentication: "post",
    requireEmailVerification: true,
    accountSubject: ({ profile }) =>
      resolveKakaoAccountSubject(profile as KakaoProfile),
    mapProfileToUser: (profile) =>
      mapKakaoProfileToUser(profile as KakaoProfile),
  };
}
