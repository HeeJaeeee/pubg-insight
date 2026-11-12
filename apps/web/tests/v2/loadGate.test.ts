import { describe, expect, it } from "vitest";

import { estimateRemainingSeconds, evaluateLoadGate, formatEta, observedSecondsPerMatch, partialRevealReady, revealEtaSeconds, revealTarget, type GateInput } from "../../src/v2/data/loadGate";

const ok = { isFetched: true, isError: false };
const loading = { isFetched: false, isError: false };
const failed = { isFetched: true, isError: true };

const base: GateInput = {
  player: { ...ok, hasData: true },
  season: ok,
  ranked: ok,
  lifetime: ok,
  matches: ok,
  weapons: { ...ok, hasData: true },
  attachments: "loaded",
  analysis: { ready: 32, total: 32, inFlight: false },
  analysisWaitedOut: false,
};

describe("evaluateLoadGate", () => {
  it("opens only when every opening section and the match analysis are final", () => {
    expect(evaluateLoadGate(base).status).toBe("ready");
    expect(evaluateLoadGate({ ...base, attachments: "loading" }).status).toBe("loading");
    expect(evaluateLoadGate({ ...base, ranked: loading }).status).toBe("loading");
    // still analysing on the server: statistics would be half-counted
    expect(evaluateLoadGate({ ...base, analysis: { ready: 10, total: 32, inFlight: true } }).status).toBe("loading");
    expect(evaluateLoadGate({ ...base, analysis: null }).status).toBe("loading");
  });

  it("opens with live progress only after the analysis wait runs out", () => {
    expect(
      evaluateLoadGate({ ...base, analysis: { ready: 10, total: 32, inFlight: true }, analysisWaitedOut: true }).status,
    ).toBe("ready");
  });

  it("keeps the loading screen with the failed sections instead of revealing holes", () => {
    const result = evaluateLoadGate({ ...base, weapons: { ...failed, hasData: false }, attachments: "none" });
    expect(result.status).toBe("failed");
    expect(result.failed).toEqual(["무기 분석"]);
  });

  it("a player without guns does not wait for parts", () => {
    expect(evaluateLoadGate({ ...base, attachments: "none" }).status).toBe("ready");
  });
});

describe("analysis ETA", () => {
  it("falls back to the default per-match estimate, then uses the observed rate", () => {
    expect(estimateRemainingSeconds([{ at: 0, ready: 0 }], 10)).toBe(25);
    // 4 matches in 20 s = 5 s/match; 6 remaining = 30 s
    expect(estimateRemainingSeconds([{ at: 0, ready: 0 }, { at: 20_000, ready: 4 }], 10)).toBe(30);
    expect(estimateRemainingSeconds([{ at: 0, ready: 10 }], 10)).toBeNull();
    expect(estimateRemainingSeconds([], 10)).toBeNull();
  });

  it("formats seconds as Korean durations", () => {
    expect(formatEta(40)).toBe("약 40초");
    expect(formatEta(130)).toBe("약 2분 10초");
    expect(formatEta(120)).toBe("약 2분");
  });
});

describe("fallbackRemainingSeconds (round 17: a time is always shown after 5 s)", () => {
  it("still estimates when the matches are analysed but weapon / parts analysis is running", async () => {
    const { fallbackRemainingSeconds, ETA_FORCE_AFTER_MS } = await import("../../src/v2/data/loadGate");
    expect(ETA_FORCE_AFTER_MS).toBe(5_000);
    // only parts left
    expect(fallbackRemainingSeconds({ remainingSteps: 1, analysisRemaining: 0, weaponsPending: 0 })).toBe(15);
    // weapons + parts, 8 matches still feeding weapon analysis
    expect(fallbackRemainingSeconds({ remainingSteps: 2, analysisRemaining: 0, weaponsPending: 8 })).toBe(50);
    // never below the margin, never negative inputs
    expect(fallbackRemainingSeconds({ remainingSteps: -1, analysisRemaining: -3, weaponsPending: 0 })).toBe(10);
  });

  it("the countdown from a fallback estimate never jumps back up without progress", async () => {
    const { nextEtaDeadline } = await import("../../src/v2/data/loadGate");
    const first = nextEtaDeadline(null, { seconds: 15, at: 0, ready: 7 });
    const again = nextEtaDeadline(first, { seconds: 15, at: 4_000, ready: 7 });
    expect(again.deadline).toBe(15_000);
    const progressed = nextEtaDeadline(again, { seconds: 10, at: 12_000, ready: 8 });
    expect(progressed.deadline).toBe(22_000);
  });
});

describe("partial reveal", () => {
  it("targets the newest 8 matches, or all of them when there are fewer", () => {
    expect(revealTarget(32)).toBe(8);
    expect(revealTarget(5)).toBe(5);
    expect(revealTarget(0)).toBe(0);
  });

  it("is ready only when both the match list and the weapon analytics cover the target", () => {
    expect(partialRevealReady(7, 32, 25)).toBe(false);
    expect(partialRevealReady(8, 32, 24)).toBe(true);
    // matches counted, but the weapon analytics still wait on most of them
    expect(partialRevealReady(8, 32, 30)).toBe(false);
    expect(partialRevealReady(0, 0, 0)).toBe(false);
  });

  it("opens the gate while the rest of the matches are still being analysed", () => {
    const early: GateInput = { ...base, analysis: { ready: 8, total: 32, inFlight: true, partial: true } };
    expect(evaluateLoadGate(early).status).toBe("ready");
    // every other section is still required
    expect(evaluateLoadGate({ ...early, ranked: loading }).status).toBe("loading");
    expect(evaluateLoadGate({ ...early, attachments: "loading" }).status).toBe("loading");
    expect(evaluateLoadGate({ ...early, analysis: { ready: 7, total: 32, inFlight: true, partial: false } }).status).toBe("loading");
  });

  it("takes only the skipped own work off the estimate, never scaling a queue wait", () => {
    // alone: 32 matches at 2.5 s across the workers, the estimate carries the server's safety margin
    expect(revealEtaSeconds(110, 0, 32)).toBe(50);
    // 200 s of queue ahead plus own work: only the 24 skipped matches (60 s) come off
    expect(revealEtaSeconds(300, 0, 32)).toBe(240);
    // never below the own work still needed for the first 8
    expect(revealEtaSeconds(30, 0, 32)).toBe(20);
    // fewer matches than the target: nothing is skipped
    expect(revealEtaSeconds(10, 0, 5)).toBe(13);
    expect(revealEtaSeconds(30, 32, 32)).toBe(30);
  });

  it("uses the observed throughput when progress has been seen", () => {
    expect(observedSecondsPerMatch([])).toBe(2.5);
    expect(observedSecondsPerMatch([{ at: 0, ready: 0 }, { at: 10_000, ready: 4 }])).toBe(2.5);
    expect(observedSecondsPerMatch([{ at: 0, ready: 0 }, { at: 20_000, ready: 4 }])).toBe(5);
    expect(revealEtaSeconds(200, 4, 32, 5)).toBe(80);
  });
});
