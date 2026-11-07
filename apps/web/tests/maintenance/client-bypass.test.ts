// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const token = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/serviceToken", () => ({ getServiceToken: token.get }));

import { fetchWithMaintenanceBypass } from "@/api/client";

const refusal = () =>
  new Response(JSON.stringify({ detail: { code: "MAINTENANCE_MODE", message: "x" } }), { status: 503, headers: { "content-type": "application/json" } });
const request = (headers: Record<string, string> = {}) => new Request("https://pubginsight.com/api/v1/players/steam/x", { headers });

beforeEach(() => token.get.mockReset());
const unauthorized = () => new Response("{}", { status: 401 });

describe("administrator retry on a maintenance refusal", () => {
  it("passes ordinary responses straight through without asking for a token", async () => {
    const transport = vi.fn(async () => new Response("{}", { status: 200 }));
    expect((await fetchWithMaintenanceBypass(request(), transport)).status).toBe(200);
    expect(token.get).not.toHaveBeenCalled();
  });
  it("retries once with the service token and then attaches it at once", async () => {
    token.get.mockResolvedValue("admin-jwt");
    const transport = vi.fn(async (r: Request) => (r.headers.get("authorization") === "Bearer admin-jwt" ? new Response("{}", { status: 200 }) : refusal()));
    expect((await fetchWithMaintenanceBypass(request(), transport)).status).toBe(200);
    expect(transport).toHaveBeenCalledTimes(2);
    transport.mockClear();
    expect((await fetchWithMaintenanceBypass(request(), transport)).status).toBe(200);
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it("leaves a non-administrator on the refusal and stops attaching tokens", async () => {
    token.get.mockResolvedValue("user-jwt");
    const transport = vi.fn(async (_request: Request) => refusal());
    const first = await fetchWithMaintenanceBypass(request(), transport);
    expect(first.status).toBe(503);
    transport.mockClear();
    await fetchWithMaintenanceBypass(request(), transport);
    // the bypass flag was not kept: the first attempt carries no token, and there is exactly one retry (no loop)
    expect(transport).toHaveBeenCalledTimes(2);
    expect((transport.mock.calls[0][0] as unknown as Request).headers.has("authorization")).toBe(false);
  });
  it("sends nothing extra when nobody is signed in", async () => {
    token.get.mockResolvedValue(null);
    const transport = vi.fn(async () => refusal());
    expect((await fetchWithMaintenanceBypass(request(), transport)).status).toBe(503);
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it("does not touch requests that already carry credentials or other 503 bodies", async () => {
    const transport = vi.fn(async () => refusal());
    await fetchWithMaintenanceBypass(request({ authorization: "Bearer own" }), transport);
    expect(token.get).not.toHaveBeenCalled();
    const other = vi.fn(async () => new Response(JSON.stringify({ detail: { code: "BUSY" } }), { status: 503 }));
    expect((await fetchWithMaintenanceBypass(request(), other)).status).toBe(503);
    expect(other).toHaveBeenCalledTimes(1);
    expect(token.get).not.toHaveBeenCalled();
  });
  it("refreshes an expired service token once when the guard answers 401", async () => {
    token.get.mockImplementation(async (options?: { forceRefresh?: boolean }) => (options?.forceRefresh ? "fresh-jwt" : "stale-jwt"));
    const transport = vi.fn(async (r: Request) => {
      const auth = r.headers.get("authorization");
      if (auth === "Bearer fresh-jwt") return new Response("{}", { status: 200 });
      return auth === "Bearer stale-jwt" ? unauthorized() : refusal();
    });
    expect((await fetchWithMaintenanceBypass(request(), transport)).status).toBe(200);
    expect(token.get).toHaveBeenLastCalledWith({ forceRefresh: true });
  });
  it("gives up after one refresh instead of looping", async () => {
    token.get.mockResolvedValue("bad");
    const transport = vi.fn(async (r: Request) => (r.headers.has("authorization") ? unauthorized() : refusal()));
    expect((await fetchWithMaintenanceBypass(request(), transport)).status).toBe(503);
    expect(transport).toHaveBeenCalledTimes(3); // plain, token, refreshed token
  });
});
