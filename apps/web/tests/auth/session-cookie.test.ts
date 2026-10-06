import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildSessionCookiePolicy } from "../../src/auth/config";

const AUTH_ROOT = join(__dirname, "..", "..", "src", "auth");

function authSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? authSourceFiles(path) : path.endsWith(".ts") ? [path] : [];
  });
}

describe("Better Auth session cookie policy", () => {
  it("keeps local cookies host-only HttpOnly SameSite=Lax and explicitly disables cross-subdomain cookies", () => {
    const policy = buildSessionCookiePolicy("local");
    expect(policy.useSecureCookies).toBe(false);
    expect(policy.crossSubDomainCookies).toEqual({ enabled: false });
    expect(policy.defaultCookieAttributes).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
    expect(policy.defaultCookieAttributes).not.toHaveProperty("domain");
  });

  it("turns Secure on explicitly in production without enabling a Domain cookie", () => {
    const policy = buildSessionCookiePolicy("production");
    expect(policy.useSecureCookies).toBe(true);
    expect(policy.crossSubDomainCookies).toEqual({ enabled: false });
    expect(policy.defaultCookieAttributes).not.toHaveProperty("domain");
  });

  it("never persists Better Auth service JWTs in browser storage", () => {
    const source = authSourceFiles(AUTH_ROOT)
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    expect(source).not.toMatch(/localStorage|sessionStorage/);
  });
});
