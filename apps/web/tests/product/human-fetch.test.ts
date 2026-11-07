// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.resetModules());

it("deduplicates parallel verification, scopes proof and retries once", async () => {
  const { fetchWithHumanVerification } = await import("@/api/humanVerification");
  const request = new Request("https://pubginsight.com/api/v1/players/steam/A/lifetime");
  let challenges = 0;
  const listener = (event: Event) => {
    challenges++;
    const { scope, complete } = (event as CustomEvent).detail;
    expect(scope).toBe("/api/v1/players/steam/A");
    queueMicrotask(() => complete({ grant: "a".repeat(64), expires: Date.now() / 1000 + 600 }));
  };
  window.addEventListener("pubg-human-check", listener);
  const transport = vi.fn(async (input: Request) => new Response("{}", { status: input.headers.has("x-pubg-grant") ? 200 : 428 }));
  try {
    const replies = await Promise.all([fetchWithHumanVerification(request, transport), fetchWithHumanVerification(request, transport)]);
    expect(replies.map(r => r.status)).toEqual([200, 200]);
    expect(challenges).toBe(1);
    expect(transport).toHaveBeenCalledTimes(4);
    expect(request.headers.has("x-pubg-grant")).toBe(false);
  } finally { window.removeEventListener("pubg-human-check", listener); }
});

it("keeps cached success challenge-free and cancellation bounded", async () => {
  const { fetchWithHumanVerification } = await import("@/api/humanVerification");
  const transport = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 200 })).mockResolvedValue(new Response("{}", { status: 428 }));
  const listener = (event: Event) => (event as CustomEvent).detail.complete(null);
  window.addEventListener("pubg-human-check", listener);
  try {
    const input = new Request("https://pubginsight.com/api/v1/players/steam/A");
    expect((await fetchWithHumanVerification(input, transport)).status).toBe(200);
    expect((await fetchWithHumanVerification(input, transport)).status).toBe(428);
    expect(transport).toHaveBeenCalledTimes(2);
  } finally { window.removeEventListener("pubg-human-check", listener); }
});

it.each([200, 428])("requests verification for pending/denied reads and reuses newer grants for delayed428 (%s)", async (status) => {
  const { fetchWithHumanVerification } = await import("@/api/humanVerification");
  const checks: CustomEvent[] = [];
  const listener = (event: Event) => { checks.push(event as CustomEvent); };
  window.addEventListener("pubg-human-check", listener);
  let release!: (response: Response) => void;
  let calls = 0;
  const transport = vi.fn((input: Request): Promise<Response> => {
    if (input.headers.has("x-pubg-grant")) return Promise.resolve(Response.json({ state: "pending" }));
    if (++calls === 2) return new Promise((resolve) => { release = resolve; });
    return Promise.resolve(Response.json({ state: "pending" }, { status }));
  });
  try {
    const input = new Request("https://pubginsight.com/api/v1/players/steam/A");
    const first = fetchWithHumanVerification(input, transport);
    const second = fetchWithHumanVerification(input, transport);
    await vi.waitFor(() => expect(checks).toHaveLength(1));
    checks[0].detail.complete({ grant: "a".repeat(64), expires: Date.now()/1000 + 600 });
    await first;
    release(new Response("{}", { status: 428 }));
    await vi.waitFor(() => expect(transport).toHaveBeenCalledTimes(4));
    expect(checks).toHaveLength(1);
    expect((await second).status).toBe(200);
  } finally { window.removeEventListener("pubg-human-check", listener); }
});

it("a pointer-intent grant lets the page's first request skip the 428 round trip", async () => {
  const { fetchWithHumanVerification, prewarmGrant } = await import("@/api/humanVerification");
  const checks: CustomEvent[] = [];
  const listener = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    checks.push(event as CustomEvent);
    queueMicrotask(() => detail.complete({ grant: "b".repeat(64), expires: Date.now() / 1000 + 600 }));
  };
  window.addEventListener("pubg-human-check", listener);
  try {
    const grant = await prewarmGrant("steam", "B");
    expect(grant?.grant).toBe("b".repeat(64));
    expect(checks[0]!.detail.speculative).toBe(true);
    expect(prewarmGrant("steam", "B")).toBeNull(); // a valid grant already exists
    const transport = vi.fn(async (input: Request) => new Response("{}", { status: input.headers.has("x-pubg-grant") ? 200 : 428 }));
    expect((await fetchWithHumanVerification(new Request("https://pubginsight.com/api/v1/players/steam/B/matches"), transport)).status).toBe(200);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(checks).toHaveLength(1);
  } finally { window.removeEventListener("pubg-human-check", listener); }
});

it("a background request asks for a grant quietly, once, and never retries after a failure", async () => {
  const { fetchWithHumanVerification } = await import("@/api/humanVerification");
  const checks: CustomEvent[] = [];
  const listener = (event: Event) => { checks.push(event as CustomEvent); (event as CustomEvent).detail.complete(null); };
  window.addEventListener("pubg-human-check", listener);
  try {
    const transport = vi.fn(async (input: Request) => {
      expect(input.headers.has("x-pubg-background")).toBe(false);
      return new Response("{}", { status: 428 });
    });
    const request = () => new Request("https://pubginsight.com/api/v1/players/steam/Bg/mastery", { headers: { "x-pubg-background": "1" } });
    expect((await fetchWithHumanVerification(request(), transport)).status).toBe(428);
    expect((await fetchWithHumanVerification(request(), transport)).status).toBe(428);
    expect(checks).toHaveLength(1);
    expect(checks[0]!.detail.speculative).toBe(true);
  } finally { window.removeEventListener("pubg-human-check", listener); }
});
