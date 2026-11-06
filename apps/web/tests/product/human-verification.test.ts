import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "@/auth/turnstile";

afterEach(() => vi.unstubAllGlobals());

describe("acquisition challenge binding", () => {
  it.each([
    { success: true, hostname: "evil.example", action: "pubg-acquire" },
    { success: true, hostname: "pubginsight.com", action: "sign-in" },
  ])("rejects a successful token from the wrong host/action", async (data) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(data)));
    const result = await verifyTurnstileToken({ token: "token", secretKey: "real-secret", mode: "live",
      environment: "production", expectedAction: "pubg-acquire", expectedHostname: "pubginsight.com" });
    expect(result.success).toBe(false);
  });
});
