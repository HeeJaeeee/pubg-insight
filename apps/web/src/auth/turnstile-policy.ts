import {
  calculateProgressiveBackoff,
  getAccountAbuseBucketKey,
  getIpAbuseBucketKey,
  recordAuthAttempt,
  type AbuseRedis,
  type RiskLevel,
} from "@/auth/abuse";
import { resolveClientIp } from "@/auth/request-policy";
import {
  verifyTurnstileToken,
  type TurnstileVerificationInput,
  type TurnstileVerificationResult,
} from "@/auth/turnstile";

export type AuthChallengeAction = "sign-in" | "sign-up" | "password-reset";
export type AuthChallengeCode = "TURNSTILE_REQUIRED" | "TURNSTILE_INVALID" | "AUTH_BACKOFF";

export interface AuthChallengeContext {
  action: AuthChallengeAction;
  redis: AbuseRedis;
  bucketKeys: string[];
}

export interface AuthChallengeDecision {
  allowed: boolean;
  riskLevel: RiskLevel;
  code?: AuthChallengeCode;
  status?: 403 | 429;
  retryAfterSeconds?: number;
  context: AuthChallengeContext;
}

export interface EvaluateAuthChallengeInput {
  action: AuthChallengeAction;
  identifier?: string;
  headers: Headers;
  environment: "local" | "parity" | "production";
  secret: string;
  token?: string;
  turnstileSecretKey?: string;
  turnstileMode?: "test" | "live";
}

export interface EvaluateAuthChallengeDependencies {
  redis: AbuseRedis;
  verifyToken?: (
    input: TurnstileVerificationInput,
  ) => Promise<TurnstileVerificationResult>;
}

async function readAttemptCount(redis: AbuseRedis, key: string): Promise<number> {
  const raw = await redis.get(key);
  if (!raw) return 0;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export async function evaluateAuthChallenge(
  input: EvaluateAuthChallengeInput,
  dependencies: EvaluateAuthChallengeDependencies,
): Promise<AuthChallengeDecision> {
  const clientIp = resolveClientIp(input.headers, input.environment);
  const ipKey = getIpAbuseBucketKey(clientIp);
  const bucketKeys = [ipKey];

  if (input.action === "sign-in" && input.identifier?.trim()) {
    bucketKeys.unshift(getAccountAbuseBucketKey(input.identifier, input.secret));
  }

  const counts = await Promise.all(
    bucketKeys.map((key) => readAttemptCount(dependencies.redis, key)),
  );
  const risk = calculateProgressiveBackoff(Math.max(0, ...counts));
  const context: AuthChallengeContext = {
    action: input.action,
    redis: dependencies.redis,
    bucketKeys,
  };

  if (risk.blocked) {
    return {
      allowed: false,
      riskLevel: risk.riskLevel,
      code: "AUTH_BACKOFF",
      status: 429,
      retryAfterSeconds: risk.retryAfterSeconds,
      context,
    };
  }

  if (risk.riskLevel === "low") {
    return {
      allowed: true,
      riskLevel: risk.riskLevel,
      context,
    };
  }

  const token = input.token?.trim();
  if (!token) {
    return {
      allowed: false,
      riskLevel: risk.riskLevel,
      code: "TURNSTILE_REQUIRED",
      status: 403,
      context,
    };
  }

  const verifier = dependencies.verifyToken ?? verifyTurnstileToken;
  const verification = await verifier({
    token,
    remoteIp: clientIp,
    secretKey: input.turnstileSecretKey,
    mode: input.turnstileMode,
    environment: input.environment,
  });

  if (!verification.success) {
    return {
      allowed: false,
      riskLevel: risk.riskLevel,
      code: "TURNSTILE_INVALID",
      status: 403,
      context,
    };
  }

  return {
    allowed: true,
    riskLevel: risk.riskLevel,
    context,
  };
}

export async function recordAuthChallengeOutcome(
  context: AuthChallengeContext,
  success: boolean,
): Promise<void> {
  if (success) {
    if (context.action !== "sign-in") return;
    for (const key of context.bucketKeys) {
      await recordAuthAttempt(context.redis, key, true);
    }
    return;
  }

  for (const key of context.bucketKeys) {
    await recordAuthAttempt(context.redis, key, false);
  }
}
