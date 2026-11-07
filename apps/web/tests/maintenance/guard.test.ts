import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), admin: vi.fn() }));
vi.mock("@/maintenance/flag", async (orig) => ({ ...(await orig<object>()), readMaintenance: mocks.read }));
vi.mock("@/maintenance/admin", () => ({ isMaintenanceAdmin: mocks.admin, resetAdminVerdicts: () => undefined }));

import { MAINTENANCE_CLOSED_AUTH, maintenanceRefusal } from "@/maintenance/guard";
import { maintenanceLoginKey, matchesLoginKey } from "@/maintenance/loginKey";

const request = (headers: Record<string, string> = {}) => new Request("https://pubginsight.com/api/og/parts", { headers });

beforeEach(() => {
  mocks.read.mockReset();
  mocks.admin.mockReset();
});

describe("route handler gate", () => {
  it("lets everything through while the flag is off", async () => {
    mocks.read.mockResolvedValue(null);
    expect(await maintenanceRefusal(request())).toBeNull();
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("refuses non-administrators with the same 503 body the API uses and lets administrators through", async () => {
    mocks.read.mockResolvedValue({ message: "Back soon", until: null });
    mocks.admin.mockResolvedValue(false);
    const refused = (await maintenanceRefusal(request()))!;
    expect(refused.status).toBe(503);
    expect(refused.headers.get("cache-control")).toBe("no-store");
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThanOrEqual(30);
    expect((await refused.json()).detail).toMatchObject({ code: "MAINTENANCE_MODE", message: "Back soon" });
    mocks.admin.mockResolvedValue(true);
    expect(await maintenanceRefusal(request({ cookie: "better-auth.session_token=a" }))).toBeNull();
  });
  it("keeps sign-up, password reset and mail routes closed but not sign-in, two-factor, session, token or sign-out", () => {
    for (const path of ["/api/auth/sign-up/email", "/api/auth/request-password-reset", "/api/auth/reset-password", "/api/auth/send-verification-email", "/api/auth/verify-email", "/api/auth/change-email"]) {
      expect(MAINTENANCE_CLOSED_AUTH.test(path), path).toBe(true);
    }
    for (const path of ["/api/auth/sign-in/email", "/api/auth/sign-in/social", "/api/auth/two-factor/verify-totp", "/api/auth/get-session", "/api/auth/token", "/api/auth/jwks", "/api/auth/sign-out", "/api/auth/callback/google", "/api/auth/admin/list-users"]) {
      expect(MAINTENANCE_CLOSED_AUTH.test(path), path).toBe(false);
    }
  });
});

describe("maintenance sign-in key", () => {
  it("is stable per secret, 24 hex characters, and compared exactly", () => {
    const key = maintenanceLoginKey("secret-a");
    expect(key).toMatch(/^[0-9a-f]{24}$/);
    expect(maintenanceLoginKey("secret-a")).toBe(key);
    expect(maintenanceLoginKey("secret-b")).not.toBe(key);
    expect(matchesLoginKey(key, key)).toBe(true);
    for (const bad of [null, "", key.slice(1), key + "0", key.toUpperCase()]) expect(matchesLoginKey(bad, key)).toBe(false);
  });
});
