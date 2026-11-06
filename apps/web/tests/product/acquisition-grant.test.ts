import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/auth/redis", () => ({ getAuthRedis: vi.fn() }));
vi.mock("@/auth/turnstile", () => ({ verifyTurnstileToken: vi.fn() }));
import { getAuthRedis } from "@/auth/redis";
import { verifyTurnstileToken } from "@/auth/turnstile";

const store = { eval: vi.fn(), set: vi.fn() };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("BETTER_AUTH_URL", "https://pubginsight.com");
  vi.stubEnv("PUBG_ACQUISITION_TURNSTILE_SECRET_KEY", "dedicated-fixture-secret");
  vi.mocked(getAuthRedis).mockReturnValue(store as never);
  vi.mocked(verifyTurnstileToken).mockResolvedValue({ success: true });
  store.eval.mockResolvedValue(1); store.set.mockResolvedValue("OK");
});
const request = (origin = "https://pubginsight.com", scope = "/api/v1/players/steam/A") => new Request("https://pubginsight.com/api/pubg/verify", {
  method: "POST", headers: { origin, "x-real-ip": "198.51.100.1" }, body: JSON.stringify({ token: "challenge", scope }),
});

it("rejects cross-origin verification before reading Redis or Turnstile", async () => {
  const { POST } = await import("@/app/api/pubg/verify/route");
  expect((await POST(request("https://evil.example"))).status).toBe(403);
  expect(verifyTurnstileToken).not.toHaveBeenCalled();
  expect(store.set).not.toHaveBeenCalled();
});
it("issues only a short-lived scoped IP-bound opaque grant", async () => {
  const { POST } = await import("@/app/api/pubg/verify/route");
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect((await response.json()).grant).toMatch(/^[0-9a-f]{64}$/);
  const [key, raw, ex, ttl] = store.set.mock.calls[0];
  expect(key).toMatch(/^abuse:pubg:grant:[0-9a-f]{64}$/);
  expect(JSON.parse(raw)).toMatchObject({ ip: "198.51.100.1", scope: "/api/v1/players/steam/A" });
  expect([ex, ttl]).toEqual(["EX", 600]);
  expect(verifyTurnstileToken).toHaveBeenCalledWith(expect.objectContaining({ secretKey: "dedicated-fixture-secret", expectedAction: "pubg-acquire", expectedHostname: "pubginsight.com" }));
});
it("fails closed when the acquisition secret is missing instead of using the login secret", async () => {
  const { POST } = await import("@/app/api/pubg/verify/route");
  vi.stubEnv("PUBG_ACQUISITION_TURNSTILE_SECRET_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "unrelated-login-secret");
  expect((await POST(request())).status).toBe(503);
  expect(store.set).not.toHaveBeenCalled();
});
it("does not issue when verification fails or its store is unavailable", async () => {
  const { POST } = await import("@/app/api/pubg/verify/route");
  vi.mocked(verifyTurnstileToken).mockResolvedValueOnce({ success: false });
  expect((await POST(request())).status).toBe(403);
  expect(store.set).not.toHaveBeenCalled();
  store.eval.mockRejectedValueOnce(new Error("offline"));
  expect((await POST(request())).status).toBe(503);
});
it("limits challenge issuance and rejects arbitrary resource scopes", async () => {
  const { POST } = await import("@/app/api/pubg/verify/route");
  store.eval.mockResolvedValueOnce(11);
  expect((await POST(request())).status).toBe(429);
  expect((await POST(request("https://pubginsight.com", "/api/v1"))).status).toBe(400);
  expect(store.set).not.toHaveBeenCalled();
});
