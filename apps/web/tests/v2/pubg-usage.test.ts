import { describe, expect, it } from "vitest";

import type { PubgUsage } from "../../src/api/pubgUsage";
import { kstHourLabel, usageFigures } from "../../src/v2/scenes/admin/PubgUsagePanel";

const base: PubgUsage = {
  available: true,
  limit_per_minute: 10,
  interactive_reserve: 3,
  limit_source: "observed",
  configured_limit_per_minute: 10,
  override_limit_per_minute: null,
  observed_limit_per_minute: 10,
  observed_remaining: 4,
  observed_reset_at: null,
  observed_at: 1_790_000_000,
  window_used: 6,
  blocked_seconds: 0,
  hourly: [
    { hour: "2026092700", metered: 120, matches: 30, telemetry: 30, throttled: 0 },
    { hour: "2026092701", metered: 300, matches: 10, telemetry: 12, throttled: 2 },
    { hour: "2026092702", metered: 45, matches: 4, telemetry: 5, throttled: 0 },
  ],
};

describe("PUBG usage panel figures (round 17)", () => {
  it("summarises the current minute, this hour and the last 24 h", () => {
    const f = usageFigures(base);
    expect(f.windowPct).toBe(60);
    expect(f.thisHour).toBe(45);
    expect(f.thisHourDownloads).toBe(9);
    expect(f.dayMetered).toBe(465);
    expect(f.dayDownloads).toBe(91);
    expect(f.dayThrottled).toBe(2);
    expect(f.peakPerMinute).toBe(5); // busiest hour 300 calls = 5/min on average
    expect(f.hourCapacity).toBe(600);
  });

  it("caps the meter and copes with no history", () => {
    const f = usageFigures({ ...base, window_used: 25, hourly: [] });
    expect(f.windowPct).toBe(100);
    expect(f.thisHour).toBe(0);
    expect(f.peakPerMinute).toBe(0);
  });

  it("labels UTC hour buckets in Korea time", () => {
    expect(kstHourLabel("2026092700")).toBe("9시");
    expect(kstHourLabel("2026092715")).toBe("0시");
  });
});
