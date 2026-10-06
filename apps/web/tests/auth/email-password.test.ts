import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = join(__dirname, "..", "..");
const SERVER = join(WEB_ROOT, "src", "auth", "server.ts");

describe("Better Auth email/password lifecycle contract", () => {
  it("requires verified email before session creation", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).toContain("requireEmailVerification: true");
    expect(source).toContain("minPasswordLength: 15");
    expect(source).toContain("maxPasswordLength: 128");
    expect(source).toContain("revokeSessionsOnPasswordReset: true");
    expect(source).toContain("haveIBeenPwned");
  });

  it("keeps auth lifecycle responses generic and provider delivery explicit", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).toContain("sendVerificationEmail");
    expect(source).toContain("sendResetPassword");
    expect(source).toContain("createAuthMailProvider");
    expect(source).not.toContain("createLocalMailpitProvider");
    expect(source).toContain("if (!result.ok) throw");
    expect(source).not.toMatch(/user\.(email|id).*not found/i);
  });

  it("does not expose JWT or credentials through browser storage", () => {
    const source = readFileSync(SERVER, "utf8");
    expect(source).not.toMatch(/localStorage|sessionStorage|password.*log/i);
  });
});
