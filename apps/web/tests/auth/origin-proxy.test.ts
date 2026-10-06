import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { readAuthConfig } from "../../src/auth/config";
import { isOriginTrusted, resolveClientIp } from "../../src/auth/request-policy";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..");
const APACHE_PROD = join(REPO_ROOT, "infra", "apache", "pubg-insight.conf");
const APACHE_PARITY = join(REPO_ROOT, "infra", "apache", "parity.conf");

describe("Origin and proxy security policy", () => {
  describe("isOriginTrusted", () => {
    const config = readAuthConfig({
      BETTER_AUTH_URL: "https://pubginsight.com",
      BETTER_AUTH_SECRET: "test-secret-long-enough-for-better-auth-12345",
      DATABASE_URL: "postgresql://localhost:5432/db",
      REDIS_URL: "redis://localhost:6379/0",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://pubginsight.com",
      BETTER_AUTH_JWT_ISSUER: "https://pubginsight.com",
      BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
      APP_ENV: "production",
    });

    it("accepts only the canonical production baseURL", () => {
      expect(isOriginTrusted("https://pubginsight.com", config)).toBe(true);
      expect(isOriginTrusted("https://www.pubginsight.com", config)).toBe(false);
    });

    it("rejects unauthorized origins, unknown schemes, and attacker domains", () => {
      expect(isOriginTrusted("https://evil-attacker.com", config)).toBe(false);
      expect(isOriginTrusted("http://pubginsight.com", config)).toBe(false); // HTTP rejected when HTTPS configured
      expect(isOriginTrusted("https://sub.pubginsight.com", config)).toBe(false); // Subdomains not implicitly trusted
      expect(isOriginTrusted("null", config)).toBe(false);
      expect(isOriginTrusted("", config)).toBe(false);
    });
  });

  describe("resolveClientIp", () => {
    it("trusts Apache-overwritten X-Real-IP in production and ignores spoofed X-Forwarded-For", () => {
      const headers = new Headers();
      headers.set("x-real-ip", "203.0.113.50");
      headers.set("x-forwarded-for", "198.51.100.1, 10.0.0.1"); // Attacker attempting to cycle spoofed IP
      headers.set("cf-connecting-ip", "198.51.100.99");

      const resolved = resolveClientIp(headers, "production");
      expect(resolved).toBe("203.0.113.50");
    });

    it("rejects requests missing X-Real-IP in production environment", () => {
      const headers = new Headers();
      headers.set("x-forwarded-for", "198.51.100.1");

      expect(() => resolveClientIp(headers, "production")).toThrow(
        /missing trusted proxy x-real-ip/i,
      );
    });

    it("allows loopback fallback in local development environment", () => {
      const emptyHeaders = new Headers();
      expect(resolveClientIp(emptyHeaders, "local")).toBe("127.0.0.1");

      const localWithRealIp = new Headers();
      localWithRealIp.set("x-real-ip", "10.0.2.15");
      expect(resolveClientIp(localWithRealIp, "local")).toBe("10.0.2.15");
    });
  });

  describe("Apache proxy configuration invariants", () => {
    it("enforces explicit unsetting and overwriting of X-Real-IP in Apache templates", () => {
      for (const confPath of [APACHE_PROD, APACHE_PARITY]) {
        const content = readFileSync(confPath, "utf8");
        expect(content).toContain("RequestHeader unset X-Real-IP");
        expect(content).toMatch(/RequestHeader set X-Real-IP "expr=%\{REMOTE_ADDR\}"/);
        expect(content).toMatch(/ProxyPass\s+["']?\/api\/auth\/["']?/);
      }
    });
  });
});
