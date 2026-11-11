import { describe, expect, it } from "vitest";

import { resolveTraffic, type TrafficSummary } from "../../src/api/traffic";
import { trafficFigures } from "../../src/v2/scenes/admin/TrafficPanel";

const windowFixture = {
  covered_since: 1_790_000_000,
  visitors_since: 1_790_000_000,
  requests: 1000,
  visitors: 120,
  bytes: 5_242_880,
  status: { "2xx": 940, "3xx": 0, "4xx": 50, "5xx": 10 },
  bots: 200,
  humans: 800,
  top_paths: [{ path: "/", count: 400 }],
  top_referrers: [{ host: "www.google.com", count: 30 }],
};

describe("trafficFigures", () => {
  it("derives error rate, bot share and megabytes", () => {
    expect(trafficFigures(windowFixture)).toEqual({ errorRate: 0.06, botShare: 0.2, megabytes: 5 });
  });

  it("is all zero for an empty window instead of dividing by zero", () => {
    const empty = { ...windowFixture, requests: 0, bytes: 0, bots: 0, humans: 0, status: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 } };
    expect(trafficFigures(empty)).toEqual({ errorRate: 0, botShare: 0, megabytes: 0 });
  });
});

describe("resolveTraffic", () => {
  it("treats a 404 (API not released yet) as no data", () => {
    expect(resolveTraffic(undefined, { detail: "Not Found" }, 404)).toEqual({ available: false, stale: false });
  });

  it("returns the document when the API answers", () => {
    const data: TrafficSummary = { available: true, stale: false, generated_at: 1, windows: { "24h": windowFixture, "7d": windowFixture } };
    expect(resolveTraffic(data, undefined, 200)).toBe(data);
  });

  it("throws on other failures so the panel shows its error state", () => {
    expect(() => resolveTraffic(undefined, { detail: { message: "boom" } }, 500)).toThrow("boom");
  });
});
