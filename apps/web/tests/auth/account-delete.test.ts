import { describe, expect, it, vi } from "vitest";

import {
  AppAccountCleanup,
  DefaultAppAccountCleanup,
  isSessionFreshForDeletion,
  processAccountDeletion,
  type AppAccountCleanupHandler,
} from "../../src/auth/account-lifecycle";

describe("Account deletion lifecycle and application cleanup boundary", () => {
  describe("isSessionFreshForDeletion", () => {
    it("considers sessions created within freshSessionMaxAgeSeconds fresh", () => {
      const now = Date.now();
      expect(isSessionFreshForDeletion(now)).toBe(true);
      expect(isSessionFreshForDeletion(now - 60 * 1000, 300)).toBe(true); // 1 min old, 5 min window
    });

    it("rejects stale sessions created outside the freshness window", () => {
      const now = Date.now();
      expect(isSessionFreshForDeletion(now - 301 * 1000, 300)).toBe(false); // 5m 1s old
      expect(isSessionFreshForDeletion(now - 3600 * 1000, 300)).toBe(false); // 1 hour old
    });
  });

  describe("processAccountDeletion", () => {
    it("requires fresh session and rejects stale sessions with REAUTHENTICATION_REQUIRED", async () => {
      await expect(
        processAccountDeletion({
          authSubject: "user-123",
          password: "ValidPassword123!",
          sessionFresh: false,
        }),
      ).rejects.toThrow(/REAUTHENTICATION_REQUIRED/i);
    });

    it("requires password confirmation for credential-based accounts", async () => {
      await expect(
        processAccountDeletion({
          authSubject: "user-123",
          password: "",
          isOAuthOnly: false,
          sessionFresh: true,
        }),
      ).rejects.toThrow(/PASSWORD_REQUIRED/i);
    });

    it("allows deletion without password for OAuth-only accounts when session is fresh", async () => {
      const mockCleanup: AppAccountCleanupHandler = {
        request: vi.fn().mockResolvedValue({ cleaned: true, timestamp: new Date().toISOString() }),
        isCleaned: vi.fn().mockReturnValue(true),
      };

      const result = await processAccountDeletion(
        {
          authSubject: "oauth-user-456",
          isOAuthOnly: true,
          sessionFresh: true,
        },
        mockCleanup,
      );

      expect(result.success).toBe(true);
      expect(result.authSubject).toBe("oauth-user-456");
      expect(mockCleanup.request).toHaveBeenCalledWith("oauth-user-456");
    });

    it("invokes the AppAccountCleanup boundary idempotently", async () => {
      const authSubject = "user-to-cleanup-789";

      // First invocation
      const first = await AppAccountCleanup.request(authSubject);
      expect(first.cleaned).toBe(true);

      // Second idempotent invocation
      const second = await AppAccountCleanup.request(authSubject);
      expect(second.cleaned).toBe(true);

      expect(AppAccountCleanup.isCleaned(authSubject)).toBe(true);
    });

    it("executes registered Phase 6 application cleanup hooks on deletion", async () => {
      const cleanup = new DefaultAppAccountCleanup();
      const hook = vi.fn().mockResolvedValue(undefined);
      cleanup.registerCleanupHook(hook);

      const result = await processAccountDeletion(
        {
          authSubject: "user-with-hooks-123",
          isOAuthOnly: true,
          sessionFresh: true,
        },
        cleanup,
      );

      expect(result.success).toBe(true);
      expect(hook).toHaveBeenCalledWith("user-with-hooks-123");
      expect(cleanup.isCleaned("user-with-hooks-123")).toBe(true);
    });
  });
});
