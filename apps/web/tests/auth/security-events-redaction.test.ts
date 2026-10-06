import { afterEach, describe, expect, it, vi } from "vitest";

import { logSecurityEvent, redactSecurityDetail } from "../../src/auth/security-events";

describe("security event redaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("recursively redacts sensitive keys and credential URI userinfo", () => {
    const redacted = redactSecurityDetail({
      password: "secret-password",
      nested: {
        token: "secret-token",
        cookie: "session=secret-cookie",
        dsn: "postgresql://db-user:db-pass@postgres/pubg_insight",
        safe: "kept",
      },
      list: [{ apiKey: "secret-api-key" }, "redis://cache-user:cache-pass@redis:6379/0"],
    });

    const serialized = JSON.stringify(redacted);
    expect(redacted).toMatchObject({
      password: "[REDACTED]",
      nested: {
        token: "[REDACTED]",
        cookie: "[REDACTED]",
        safe: "kept",
      },
    });
    for (const secret of [
      "secret-password",
      "secret-token",
      "secret-cookie",
      "db-user",
      "db-pass",
      "secret-api-key",
      "cache-user",
      "cache-pass",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("redacts arbitrary nested detail before console serialization", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    logSecurityEvent({
      type: "AUTH_LOGIN_FAILURE",
      timestamp: "2026-09-15T00:00:00.000Z",
      accountBucket: "opaque-bucket",
      detail: {
        password: "secret-password",
        nested: { authorization: "Bearer secret-token", safe: "kept" },
      },
    });

    expect(info).toHaveBeenCalledTimes(1);
    const line = String(info.mock.calls[0]?.[0]);
    expect(line).toContain("AUTH_LOGIN_FAILURE");
    expect(line).toContain("opaque-bucket");
    expect(line).toContain("[REDACTED]");
    expect(line).toContain("kept");
    expect(line).not.toContain("secret-password");
    expect(line).not.toContain("secret-token");
  });
});
