import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildJwtPluginOptions, jwtPayloadFor, readAuthConfig } from "../../src/auth/config";

const WEB_ROOT = join(__dirname, "..", "..");
const SERVER = join(WEB_ROOT, "src", "auth", "server.ts");

describe("Better Auth service JWT/JWKS contract", () => {
  it("requires explicit canonical issuer and service audience", () => {
    const config = readAuthConfig({
      NODE_ENV: "test",
      APP_ENV: "local",
      BETTER_AUTH_URL: "http://localhost:3000",
      BETTER_AUTH_SECRET: "test-secret-not-for-production",
      BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3000",
      DATABASE_URL: "postgresql://localhost/test",
      REDIS_URL: "redis://localhost/0",
      BETTER_AUTH_JWT_ISSUER: "http://localhost:3000",
      BETTER_AUTH_JWT_AUDIENCE: "pubg-insight-api",
    });
    expect(config.jwtIssuer).toBe(config.url);
    expect(config.jwtAudience).toBe("pubg-insight-api");
  });

  it("pins a short-lived Ed25519 JWT and public JWKS path", () => {
    const options = buildJwtPluginOptions({
      issuer: "http://localhost:3000",
      audience: "pubg-insight-api",
    });
    expect(options.jwt).toEqual({
      issuer: "http://localhost:3000",
      audience: "pubg-insight-api",
      expirationTime: "15m",
      definePayload: jwtPayloadFor,
    });
    // minimal claims: admin gate inputs only, never email/name
    expect(jwtPayloadFor({ user: { id: "u", email: "a@b.c", role: "admin", twoFactorEnabled: true } })).toEqual({ role: "admin", twoFactorEnabled: true });
    expect(jwtPayloadFor({ user: { id: "u" } })).toEqual({ role: "user", twoFactorEnabled: false });
    expect(options.jwks).toEqual({
      jwksPath: "/jwks",
      keyPairConfig: { alg: "EdDSA", crv: "Ed25519" },
    });
  });

  it("wires the Better Auth JWT plugin without browser-storage persistence", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).toContain('from "better-auth/plugins/jwt"');
    expect(source).toContain("jwt(buildJwtPluginOptions");
    expect(source).not.toMatch(/localStorage|sessionStorage/);
  });
});
