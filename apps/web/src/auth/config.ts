import { buildKakaoOAuthConfig } from "@/auth/kakao";

export interface AuthConfig {
  url: string;
  secret: string;
  databaseUrl: string;
  redisUrl: string;
  trustedOrigins: string[];
  jwtIssuer: string;
  jwtAudience: string;
  environment: "local" | "parity" | "production";
}

type EnvInput = NodeJS.ProcessEnv | Record<string, string | undefined>;

const PRODUCTION_AUTH_ORIGIN = "https://pubginsight.com";

const required = (env: EnvInput, name: string): string => {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Missing required auth environment variable: ${name}`);
  return value;
};

/**
 * Claims FastAPI receives (besides iss/aud/exp/sub = user id). Kept minimal on purpose: no email or
 * name leaves the auth boundary; ole + 	woFactorEnabled gate the admin API server-side.
 */
export function jwtPayloadFor(session: { user: Record<string, unknown> }) {
  return {
    role: typeof session.user.role === "string" ? session.user.role : "user",
    twoFactorEnabled: session.user.twoFactorEnabled === true,
  };
}

export function buildJwtPluginOptions(input: { issuer: string; audience: string }) {
  return {
    jwt: {
      issuer: input.issuer,
      audience: input.audience,
      expirationTime: "15m" as const,
      definePayload: jwtPayloadFor,
    },
    jwks: {
      jwksPath: "/jwks",
      keyPairConfig: { alg: "EdDSA" as const, crv: "Ed25519" as const },
    },
  };
}

export function buildSessionCookiePolicy(environment: AuthConfig["environment"]) {
  return {
    useSecureCookies: environment === "production",
    crossSubDomainCookies: { enabled: false },
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax" as const,
      path: "/",
    },
  };
}

export function buildAccountPolicy(kakaoEnabled = false) {
  const trustedProviders = ["google", "discord"];
  if (kakaoEnabled) trustedProviders.push("kakao");

  return {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      disableImplicitLinking: true,
      allowDifferentEmails: false,
      allowUnlinkingAll: false,
      trustedProviders,
    },
  };
}

export function buildSocialProvidersConfig(env: EnvInput = process.env) {
  const providers: {
    google?: { clientId: string; clientSecret: string; scope: string[] };
    discord?: { clientId: string; clientSecret: string; scope: string[] };
  } = {};

  const googleClientId = env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (googleClientId && googleClientSecret) {
    providers.google = {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      scope: ["openid", "email", "profile"],
    };
  }

  const discordClientId = env.DISCORD_CLIENT_ID?.trim();
  const discordClientSecret = env.DISCORD_CLIENT_SECRET?.trim();
  if (discordClientId && discordClientSecret) {
    providers.discord = {
      clientId: discordClientId,
      clientSecret: discordClientSecret,
      scope: ["identify", "email"],
    };
  }

  return providers;
}

export function buildRateLimitPolicy(env: EnvInput = process.env) {
  const isEnabled = env.RATE_LIMIT_ENABLED === "true" || (env.APP_ENV !== "local" && env.RATE_LIMIT_ENABLED !== "false");
  return {
    enabled: isEnabled,
    storage: "secondary-storage" as const,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 60, max: 5 },
    },
  };
}

export function readAuthConfig(env: EnvInput = process.env): AuthConfig {
  const environment = (env.APP_ENV ?? "local") as AuthConfig["environment"];
  if (!["local", "parity", "production"].includes(environment)) {
    throw new Error(`Invalid APP_ENV for auth: ${environment}`);
  }

  buildKakaoOAuthConfig(env);

  const url = required(env, "BETTER_AUTH_URL");
  const secret = required(env, "BETTER_AUTH_SECRET");
  const databaseUrl = required(env, "DATABASE_URL");
  const redisUrl = required(env, "REDIS_URL");
  const trustedOrigins = required(env, "BETTER_AUTH_TRUSTED_ORIGINS")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const jwtIssuer = required(env, "BETTER_AUTH_JWT_ISSUER");
  const jwtAudience = required(env, "BETTER_AUTH_JWT_AUDIENCE");

  if (trustedOrigins.length === 0) throw new Error("BETTER_AUTH_TRUSTED_ORIGINS cannot be empty");
  if (jwtIssuer !== url) throw new Error("BETTER_AUTH_JWT_ISSUER must match BETTER_AUTH_URL");
  if (environment === "production") {
    if (url !== PRODUCTION_AUTH_ORIGIN) {
      throw new Error(`Production Better Auth URL must use canonical origin: ${PRODUCTION_AUTH_ORIGIN}`);
    }
    if (trustedOrigins.length !== 1 || trustedOrigins[0] !== PRODUCTION_AUTH_ORIGIN) {
      throw new Error(`Production trusted origin must be exactly: ${PRODUCTION_AUTH_ORIGIN}`);
    }
  }
  if (environment === "production" && env.TURNSTILE_MODE === "test") {
    throw new Error("TURNSTILE_MODE=test is forbidden in production");
  }

  return { url, secret, databaseUrl, redisUrl, trustedOrigins, jwtIssuer, jwtAudience, environment };
}
