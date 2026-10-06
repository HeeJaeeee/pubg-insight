import { createHmac } from "node:crypto";
export type RiskLevel = "low" | "medium" | "high";

export interface AbuseRedis {
  get(key: string): Promise<string | null>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
}

export interface ProgressiveBackoffResult {
  blocked: boolean;
  retryAfterSeconds: number;
  riskLevel: RiskLevel;
}

/**
 * Normalizes an account identifier and computes an HMAC-SHA256 digest
 * using the server's BETTER_AUTH_SECRET.
 * Ensures raw emails or identifiers are never persisted into Redis bucket keys.
 */
export function getAccountAbuseBucketKey(identifier: string, secret: string): string {
  const normalized = identifier.trim().toLowerCase();
  const hmac = createHmac("sha256", secret).update(normalized).digest("hex");
  return `abuse:account:${hmac}`;
}

/**
 * Normalizes an IP address into an abuse bucket key.
 */
export function getIpAbuseBucketKey(ip: string): string {
  const normalized = ip.trim();
  return `abuse:ip:${normalized}`;
}

/**
 * Progressive backoff and multi-tiered risk calculation based on failed attempt count.
 * - 1..3: low risk (normal login / initial typos)
 * - 4..5: medium risk (triggers Turnstile CAPTCHA challenge)
 * - >= 6: high risk (temporary block with bounded progressive backoff: 5s, 10s, 20s, ..., max 300s)
 */
export function calculateProgressiveBackoff(attemptCount: number): ProgressiveBackoffResult {
  if (attemptCount <= 3) {
    return {
      blocked: false,
      retryAfterSeconds: 0,
      riskLevel: "low",
    };
  }

  if (attemptCount <= 5) {
    return {
      blocked: false,
      retryAfterSeconds: 0,
      riskLevel: "medium",
    };
  }

  // High risk / blocked
  const exponent = attemptCount - 6;
  const backoff = Math.min(300, 5 * Math.pow(2, exponent));
  return {
    blocked: true,
    retryAfterSeconds: backoff,
    riskLevel: "high",
  };
}

/**
 * Records an authentication attempt against an abuse bucket in Redis.
 */
export async function recordAuthAttempt(
  redis: AbuseRedis,
  bucketKey: string,
  success: boolean,
  windowSeconds = 900,
): Promise<ProgressiveBackoffResult> {
  if (success) {
    await redis.del(bucketKey);
    return { blocked: false, retryAfterSeconds: 0, riskLevel: "low" };
  }

  const count = await redis.incr(bucketKey);
  if (count === 1) {
    await redis.expire(bucketKey, windowSeconds);
  }

  return calculateProgressiveBackoff(count);
}
