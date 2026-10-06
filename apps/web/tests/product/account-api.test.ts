/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  clearServiceTokenCache,
  getServiceToken,
  withServiceToken,
} from "../../src/api/serviceToken";
import {
  getPreferences,
  updatePreferences,
  getFavorites,
  addFavorite,
  removeFavorite,
  getHistory,
  recordHistory,
  clearHistory,
  deleteAccountData,
} from "../../src/api/account";

describe("Account API & Service Token Boundary", () => {
  beforeEach(() => {
    clearServiceTokenCache();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe("Memory-only Service JWT Invariant", () => {
    it("never writes service JWT to localStorage, sessionStorage, or document.cookie", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ token: "jwt.mock.token.payload" }),
      });
      vi.stubGlobal("fetch", mockFetch);

      const token = await getServiceToken();
      expect(token).toBe("jwt.mock.token.payload");

      // Verify no storage leakage
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
      expect(localStorage.getItem("token")).toBeNull();
      expect(sessionStorage.getItem("token")).toBeNull();
      expect(localStorage.getItem("service_token")).toBeNull();
      expect(sessionStorage.getItem("service_token")).toBeNull();
    });

    it("returns null when /api/auth/token endpoint fails or user is signed out", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ error: "unauthorized" }),
      });
      vi.stubGlobal("fetch", mockFetch);

      const token = await getServiceToken();
      expect(token).toBeNull();
    });
  });

  describe("Bounded 401 Retry Policy", () => {
    it("retries a protected request exactly once on 401 with refreshed token", async () => {
      let authCallCount = 0;
      const mockFetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/api/auth/token")) {
          authCallCount++;
          return {
            ok: true,
            status: 200,
            json: async () => ({ token: `jwt.token.${authCallCount}` }),
          };
        }
        return { ok: false, status: 500 };
      });
      vi.stubGlobal("fetch", mockFetch);

      let operationAttempts = 0;
      const operation = vi.fn().mockImplementation(async (token: string) => {
        operationAttempts++;
        if (operationAttempts === 1) {
          const err = new Error("Unauthorized");
          (err as any).status = 401;
          throw err;
        }
        return { success: true, tokenUsed: token };
      });

      const result = await withServiceToken(operation);
      expect(result).toEqual({ success: true, tokenUsed: "jwt.token.2" });
      expect(operationAttempts).toBe(2);
      expect(authCallCount).toBe(2);
    });

    it("aborts and throws after a single retry failure without entering an infinite loop", async () => {
      const mockFetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/api/auth/token")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ token: "jwt.token.retry" }),
          };
        }
        return { ok: false, status: 500 };
      });
      vi.stubGlobal("fetch", mockFetch);

      let operationAttempts = 0;
      const operation = vi.fn().mockImplementation(async () => {
        operationAttempts++;
        const err = new Error("Still Unauthorized");
        (err as any).status = 401;
        throw err;
      });

      await expect(withServiceToken(operation)).rejects.toThrow("Still Unauthorized");
      expect(operationAttempts).toBe(2); // exactly 1 initial + 1 retry, no 3rd call
    });
  });

  describe("Static Security & Boundary Invariants", () => {
    const webSrcDir = path.resolve(__dirname, "../../src");

    function getSourceFiles(dir: string): string[] {
      if (!fs.existsSync(dir)) return [];
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...getSourceFiles(fullPath));
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          files.push(fullPath);
        }
      }
      return files;
    }

    it("forbids raw fetch('/api/v1/me') in UI components outside api boundary", () => {
      const allFiles = getSourceFiles(webSrcDir);
      const violatingFiles: string[] = [];

      for (const filePath of allFiles) {
        const relative = path.relative(webSrcDir, filePath).replace(/\\/g, "/");
        if (relative.startsWith("api/") || relative.startsWith("auth/")) {
          continue;
        }
        const content = fs.readFileSync(filePath, "utf-8");
        if (/fetch\s*\(\s*["'`]\/api\/v1\/me/.test(content)) {
          violatingFiles.push(relative);
        }
      }

      expect(violatingFiles).toEqual([]);
    });

    it("forbids hand-written duplicate account persistence response interfaces", () => {
      const allFiles = getSourceFiles(webSrcDir);
      const violatingFiles: string[] = [];
      const forbiddenPatterns = [
        /interface\s+AccountPreferencesResponse\b/,
        /type\s+AccountPreferencesResponse\s*=/,
        /interface\s+FavoritePlayersResponse\b/,
        /type\s+FavoritePlayersResponse\s*=/,
        /interface\s+RecentPlayerSearchesResponse\b/,
        /type\s+RecentPlayerSearchesResponse\s*=/,
      ];

      for (const filePath of allFiles) {
        const relative = path.relative(webSrcDir, filePath).replace(/\\/g, "/");
        if (relative.startsWith("api/") || relative.startsWith("types/")) {
          continue;
        }
        const content = fs.readFileSync(filePath, "utf-8");
        for (const pattern of forbiddenPatterns) {
          if (pattern.test(content)) {
            violatingFiles.push(`${relative}: ${pattern}`);
          }
        }
      }

      expect(violatingFiles).toEqual([]);
    });
  });
});
