import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const setPassword = vi.fn();
const isPasswordCompromised = vi.fn();

vi.mock("../../src/auth/server", () => ({ getAuth: () => ({ api: { getSession, setPassword } }) }));
vi.mock("../../src/auth/config", () => ({
  readAuthConfig: () => ({ url: "https://pubginsight.com", trustedOrigins: ["https://pubginsight.com"] }),
}));
vi.mock("../../src/auth/password-breach", () => ({ isPasswordCompromised: (p: string) => isPasswordCompromised(p) }));

const { POST } = await import("../../src/app/api/account/set-password/route");

const GOOD = "correct-horse-battery-staple-42";

function req(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://pubginsight.com/api/account/set-password", {
    method: "POST",
    headers: { origin: "https://pubginsight.com", "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function code(res: Response) {
  return ((await res.json()) as { code?: string }).code;
}

describe("POST /api/account/set-password", () => {
  beforeEach(() => {
    getSession.mockReset().mockResolvedValue({ user: { id: "u1" }, session: { id: "s1" } });
    setPassword.mockReset().mockResolvedValue({ status: true });
    isPasswordCompromised.mockReset().mockResolvedValue(false);
  });

  it("sets the first password for the signed-in user", async () => {
    const res = await POST(req({ newPassword: GOOD }));
    expect(res.status).toBe(200);
    expect(setPassword).toHaveBeenCalledWith(expect.objectContaining({ body: { newPassword: GOOD } }));
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects cross-origin and origin-less requests before touching the session", async () => {
    expect((await POST(req({ newPassword: GOOD }, { origin: "https://evil.example" }))).status).toBe(403);
    const noOrigin = new Request("https://pubginsight.com/api/account/set-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: GOOD }),
    });
    expect((await POST(noOrigin)).status).toBe(403);
    expect(getSession).not.toHaveBeenCalled();
    expect(setPassword).not.toHaveBeenCalled();
  });

  it("requires a session", async () => {
    getSession.mockResolvedValue(null);
    const res = await POST(req({ newPassword: GOOD }));
    expect(res.status).toBe(401);
    expect(setPassword).not.toHaveBeenCalled();
  });

  it("enforces the password policy", async () => {
    expect(await code(await POST(req({ newPassword: "short" })))).toBe("PASSWORD_TOO_SHORT");
    expect(await code(await POST(req({ newPassword: "x".repeat(129) })))).toBe("PASSWORD_TOO_LONG");
    expect((await POST(req({ newPassword: 42 }))).status).toBe(400);
    isPasswordCompromised.mockResolvedValue(true);
    expect(await code(await POST(req({ newPassword: GOOD })))).toBe("PASSWORD_COMPROMISED");
    expect(setPassword).not.toHaveBeenCalled();
  });

  it("fails closed when the breach check is unavailable", async () => {
    isPasswordCompromised.mockRejectedValue(new Error("down"));
    const res = await POST(req({ newPassword: GOOD }));
    expect(res.status).toBe(503);
    expect(setPassword).not.toHaveBeenCalled();
  });

  it("never overwrites an existing password", async () => {
    setPassword.mockRejectedValue({ body: { code: "PASSWORD_ALREADY_SET" }, statusCode: 400 });
    const res = await POST(req({ newPassword: GOOD }));
    expect(res.status).toBe(409);
    expect(await code(res)).toBe("PASSWORD_ALREADY_SET");
  });
});
