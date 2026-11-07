import { describe, expect, it } from "vitest";

import { evaluateLoadGate, nextEtaDeadline, type GateInput } from "../../src/v2/data/loadGate";

describe("nextEtaDeadline", () => {
  it("never moves the countdown later without progress (no 23 -> 20 -> 23 loop)", () => {
    let d = nextEtaDeadline(null, { seconds: 23, at: 0, ready: 5 });
    expect(d.deadline).toBe(23_000);
    d = nextEtaDeadline(d, { seconds: 23, at: 3_000, ready: 5 });
    expect(d.deadline).toBe(23_000);
    d = nextEtaDeadline(d, { seconds: 10, at: 6_000, ready: 5 });
    expect(d.deadline).toBe(16_000);
  });

  it("accepts a later estimate once analysis progressed", () => {
    const d = nextEtaDeadline({ deadline: 23_000, ready: 5 }, { seconds: 40, at: 10_000, ready: 6 });
    expect(d).toEqual({ deadline: 50_000, ready: 6 });
  });
});

describe("evaluateLoadGate parts step", () => {
  const base: GateInput = {
    player: { isFetched: true, isError: false, hasData: true },
    season: { isFetched: true, isError: false },
    ranked: { isFetched: true, isError: false },
    lifetime: { isFetched: true, isError: false },
    matches: { isFetched: true, isError: false },
    weapons: { isFetched: false, isError: false, hasData: false },
    detail: true,
    attachments: "loading",
    analysis: { ready: 10, total: 10, inFlight: false },
    analysisWaitedOut: false,
  };
  it("is not done before the weapon list answered", () => {
    const parts = evaluateLoadGate(base).steps.find((s) => s.key === "parts");
    expect(parts?.done).toBe(false);
  });
  it("is not done while match analysis runs, even if parts answered \"none\"", () => {
    const early = { ...base, weapons: { isFetched: true, isError: false, hasData: true }, attachments: "none" as const, analysis: { ready: 3, total: 10, inFlight: true } };
    expect(evaluateLoadGate(early).steps.find((s) => s.key === "parts")?.done).toBe(false);
    expect(evaluateLoadGate({ ...early, analysis: { ready: 10, total: 10, inFlight: false } }).steps.find((s) => s.key === "parts")?.done).toBe(true);
  });
});
