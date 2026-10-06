import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  calculateProgressiveBackoff,
  getAccountAbuseBucketKey,
  getIpAbuseBucketKey,
} from "../../src/auth/abuse";
import { buildRateLimitPolicy } from "../../src/auth/config";

const WEB_ROOT = join(__dirname, "..", "..");
const SERVER = join(WEB_ROOT, "src", "auth", "server.ts");

describe("Redis abuse controls and rate limiting policy", () => {
  it("defines rate limiting rules with secondary-storage and strict endpoint limits", () => {
    const prodPolicy = buildRateLimitPolicy({ APP_ENV: "production" });

    expect(prodPolicy.enabled).toBe(true);
    expect(prodPolicy.storage).toBe("secondary-storage");
    expect(prodPolicy.customRules?.["/sign-in/email"]).toEqual({ window: 60, max: 10 });
    expect(prodPolicy.customRules?.["/sign-up/email"]).toEqual({ window: 60, max: 5 });
    expect(prodPolicy.customRules?.["/request-password-reset"]).toEqual({ window: 60, max: 5 });

    // Local Fast defaults to disabled to prevent 127.0.0.1 runner lockout, but allows explicit enablement
    const localDefault = buildRateLimitPolicy({ APP_ENV: "local" });
    expect(localDefault.enabled).toBe(false);

    const localExplicit = buildRateLimitPolicy({ APP_ENV: "local", RATE_LIMIT_ENABLED: "true" });
    expect(localExplicit.enabled).toBe(true);
  });

  it("produces HMAC pseudonymous account abuse bucket keys without leaking raw email", () => {
    const secret = "test-secret-key-12345";
    const email = "TargetUser@example.com";

    const bucketKey = getAccountAbuseBucketKey(email, secret);
    expect(bucketKey).toMatch(/^abuse:account:[0-9a-f]{64}$/);
    expect(bucketKey).not.toContain("TargetUser");
    expect(bucketKey).not.toContain("example.com");

    // Case-insensitivity
    const bucketKeyLower = getAccountAbuseBucketKey("targetuser@example.com", secret);
    expect(bucketKey).toBe(bucketKeyLower);

    // IP bucket key normalization
    const ipKey = getIpAbuseBucketKey(" 192.168.1.1 ");
    expect(ipKey).toBe("abuse:ip:192.168.1.1");
  });

  it("calculates progressive backoff and risk levels based on failed attempt count", () => {
    // Normal / initial attempts (<= 3): low risk, not blocked
    expect(calculateProgressiveBackoff(1)).toEqual({
      blocked: false,
      retryAfterSeconds: 0,
      riskLevel: "low",
    });
    expect(calculateProgressiveBackoff(3)).toEqual({
      blocked: false,
      retryAfterSeconds: 0,
      riskLevel: "low",
    });

    // Elevated failures (4-5): medium risk (triggers CAPTCHA challenge), not blocked
    expect(calculateProgressiveBackoff(4)).toEqual({
      blocked: false,
      retryAfterSeconds: 0,
      riskLevel: "medium",
    });
    expect(calculateProgressiveBackoff(5)).toEqual({
      blocked: false,
      retryAfterSeconds: 0,
      riskLevel: "medium",
    });

    // High failures (>= 6): high risk, blocked with progressive backoff
    const blocked6 = calculateProgressiveBackoff(6);
    expect(blocked6.blocked).toBe(true);
    expect(blocked6.riskLevel).toBe("high");
    expect(blocked6.retryAfterSeconds).toBe(5);

    const blocked7 = calculateProgressiveBackoff(7);
    expect(blocked7.blocked).toBe(true);
    expect(blocked7.retryAfterSeconds).toBe(10);

    const blockedHigh = calculateProgressiveBackoff(20);
    expect(blockedHigh.blocked).toBe(true);
    expect(blockedHigh.retryAfterSeconds).toBeLessThanOrEqual(300); // capped at 5 minutes
  });

  it("wires secondaryStorage and rateLimit into server Better Auth config", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).toContain("secondaryStorage");
    expect(source).toContain("buildRateLimitPolicy");
    expect(source).toContain("rateLimit: buildRateLimitPolicy()");
  });
});
