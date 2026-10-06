import { describe, expect, it, vi } from "vitest";

import { getAccountAbuseBucketKey, getIpAbuseBucketKey } from "../../src/auth/abuse";
import {
  evaluateAuthChallenge,
  recordAuthChallengeOutcome,
} from "../../src/auth/turnstile-policy";

function createRedis(initial: Record<string, number> = {}) {
  const state = new Map(Object.entries(initial).map(([key, value]) => [key, String(value)]));
  return {
    state,
    get: vi.fn(async (key: string) => state.get(key) ?? null),
    incr: vi.fn(async (key: string) => {
      const next = Number(state.get(key) ?? "0") + 1;
      state.set(key, String(next));
      return next;
    }),
    expire: vi.fn(async () => 1),
    del: vi.fn(async (...keys: string[]) => {
      let removed = 0;
      for (const key of keys) {
        if (state.delete(key)) removed += 1;
      }
      return removed;
    }),
  };
}

const hmacKey = "fixture-key";
const email = "Target.User@example.test";
const ip = "203.0.113.40";

function headersWithRealIp() {
  return new Headers({ "X-Real-IP": ip });
}

describe("server-owned auth Turnstile challenge policy", () => {
  it("allows attempts <=3 without invoking Turnstile", async () => {
    const accountKey = getAccountAbuseBucketKey(email, hmacKey);
    const ipKey = getIpAbuseBucketKey(ip);
    const redis = createRedis({ [accountKey]: 3, [ipKey]: 2 });
    const verifyToken = vi.fn();

    const decision = await evaluateAuthChallenge(
      {
        action: "sign-in",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
      },
      { redis, verifyToken },
    );

    expect(decision).toMatchObject({ allowed: true, riskLevel: "low" });
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it("requires Turnstile for attempts 4..5 and delegates only after a valid token", async () => {
    const accountKey = getAccountAbuseBucketKey(email, hmacKey);
    const redis = createRedis({ [accountKey]: 4 });

    const missing = await evaluateAuthChallenge(
      {
        action: "sign-in",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
      },
      { redis, verifyToken: vi.fn() },
    );
    expect(missing).toMatchObject({
      allowed: false,
      riskLevel: "medium",
      code: "TURNSTILE_REQUIRED",
      status: 403,
    });

    const invalidVerifier = vi.fn().mockResolvedValue({
      success: false,
      error: "INVALID_TURNSTILE_TOKEN",
    });
    const invalid = await evaluateAuthChallenge(
      {
        action: "sign-in",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
        token: "invalid-token",
        turnstileSecretKey: "fixture-turnstile-key",
      },
      { redis, verifyToken: invalidVerifier },
    );
    expect(invalid).toMatchObject({
      allowed: false,
      code: "TURNSTILE_INVALID",
      status: 403,
    });

    const validVerifier = vi.fn().mockResolvedValue({ success: true });
    const valid = await evaluateAuthChallenge(
      {
        action: "sign-in",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
        token: "valid-token",
        turnstileSecretKey: "fixture-turnstile-key",
      },
      { redis, verifyToken: validVerifier },
    );
    expect(valid).toMatchObject({ allowed: true, riskLevel: "medium" });
    expect(validVerifier).toHaveBeenCalledWith(
      expect.objectContaining({
        token: "valid-token",
        remoteIp: ip,
        environment: "production",
      }),
    );
  });

  it("blocks attempts >=6 with frozen progressive retry before Turnstile verification", async () => {
    const accountKey = getAccountAbuseBucketKey(email, hmacKey);
    const redis = createRedis({ [accountKey]: 6 });
    const verifyToken = vi.fn();

    const decision = await evaluateAuthChallenge(
      {
        action: "sign-in",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
        token: "unused-token",
      },
      { redis, verifyToken },
    );

    expect(decision).toMatchObject({
      allowed: false,
      riskLevel: "high",
      code: "AUTH_BACKOFF",
      status: 429,
      retryAfterSeconds: 5,
    });
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it("fails closed when production X-Real-IP is missing", async () => {
    await expect(
      evaluateAuthChallenge(
        {
          action: "sign-in",
          identifier: email,
          headers: new Headers(),
          environment: "production",
          secret: hmacKey,
        },
        { redis: createRedis(), verifyToken: vi.fn() },
      ),
    ).rejects.toThrow(/X-Real-IP/i);
  });

  it("never uses raw email in Redis keys and clears sign-in buckets on success", async () => {
    const redis = createRedis();
    const decision = await evaluateAuthChallenge(
      {
        action: "sign-in",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
      },
      { redis, verifyToken: vi.fn() },
    );

    const observedKeys = redis.get.mock.calls.flat().map(String);
    expect(observedKeys.length).toBe(2);
    for (const key of observedKeys) {
      expect(key).not.toContain(email);
      expect(key).not.toContain("Target.User");
      expect(key).not.toContain("example.test");
    }

    await recordAuthChallengeOutcome(decision.context, true);

    expect(redis.del).toHaveBeenCalledWith(getAccountAbuseBucketKey(email, hmacKey));
    expect(redis.del).toHaveBeenCalledWith(getIpAbuseBucketKey(ip));
  });

  it("uses only IP risk for sign-up and password-reset policy", async () => {
    const redis = createRedis({ [getIpAbuseBucketKey(ip)]: 4 });
    const verifyToken = vi.fn();

    const decision = await evaluateAuthChallenge(
      {
        action: "password-reset",
        identifier: email,
        headers: headersWithRealIp(),
        environment: "production",
        secret: hmacKey,
      },
      { redis, verifyToken },
    );

    expect(decision.code).toBe("TURNSTILE_REQUIRED");
    expect(redis.get).toHaveBeenCalledTimes(1);
    expect(redis.get).toHaveBeenCalledWith(getIpAbuseBucketKey(ip));
  });
});
