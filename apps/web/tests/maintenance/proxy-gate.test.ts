import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const flag = vi.hoisted(() => ({ read: vi.fn(), admin: vi.fn() }));
vi.mock("@/maintenance/flag", async (orig) => ({ ...(await orig<object>()), readMaintenance: flag.read }));
vi.mock("@/maintenance/admin", () => ({ isMaintenanceAdmin: flag.admin, resetAdminVerdicts: () => undefined }));

describe("page proxy gate", () => {
  async function run(path: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
    const { default: proxy } = await import("@/proxy");
    return proxy(new NextRequest(`http://localhost:3100${path}`, init));
  }
  const on = { message: "Back soon", until: null };

  it("does nothing while the flag is off", async () => {
    flag.read.mockResolvedValue(null);
    const response = await run("/players/steam/Foo");
    expect(response.status).not.toBe(503);
    expect(flag.admin).not.toHaveBeenCalled();
  });
  it("answers everyone but administrators with the 503 screen", async () => {
    flag.read.mockResolvedValue(on);
    flag.admin.mockResolvedValue(false);
    const response = await run("/players/steam/Foo");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThanOrEqual(30);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain("Back soon");
    expect((await run("/en/compare")).status).toBe(503);
  });
  it("lets an administrator through and marks the request, replacing a spoofed marker", async () => {
    flag.read.mockResolvedValue(on);
    flag.admin.mockResolvedValue(true);
    const response = await run("/compare", { headers: { cookie: "better-auth.session_token=a", "x-pi-maintenance": "on" } });
    expect(response.status).not.toBe(503);
    expect(response.headers.get("x-middleware-override-headers")).toContain("x-pi-maintenance");
    expect(response.headers.get("x-middleware-request-x-pi-maintenance")).toBe("on");
  });
  it("never trusts a client-supplied marker when the flag is off", async () => {
    flag.read.mockResolvedValue(null);
    const response = await run("/compare", { headers: { "x-pi-maintenance": "on" } });
    expect(response.headers.get("x-middleware-request-x-pi-maintenance")).toBeNull();
  });
  it("hides the sign-in page too: it opens only with the administrators' key", async () => {
    const { maintenanceLoginKey } = await import("@/maintenance/loginKey");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-maintenance");
    const key = maintenanceLoginKey("test-secret-for-maintenance");
    flag.read.mockResolvedValue(on);
    flag.admin.mockResolvedValue(false);
    expect((await run("/login")).status).toBe(503);
    expect((await run("/login?next=%2F")).status).toBe(503);
    expect((await run("/en/login?next=%2F")).status).toBe(503);
    expect((await run("/login?mk=wrong")).status).toBe(503);
    expect((await run(`/signup?mk=${key}`)).status).toBe(503); // the key opens the sign-in form only
    expect((await run(`/login?mk=${key}`)).status).not.toBe(503);
    expect((await run(`/en/login?next=%2F&mk=${key}`)).status).not.toBe(503);
    vi.unstubAllEnvs();
  });
  it("without an auth secret nothing opens the sign-in page", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    flag.read.mockResolvedValue(on);
    flag.admin.mockResolvedValue(false);
    expect((await run("/login?mk=")).status).toBe(503);
    vi.unstubAllEnvs();
  });
});
