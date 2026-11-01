import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SERVING_MAX_POLLS } from "@/api/product";

/** The yellow ring must not stop before the "loading" status can (it did at 192 s while 60 polls x 3 s + latency run longer). */
describe("sync spinner lifetime", () => {
  it("outlasts the longest polling window", () => {
    const css = readFileSync(join(__dirname, "../../src/v2/scenes/player/identity.module.css"), "utf8");
    const m = /animation:\s*v2-sync-spin\s+(\d+)ms\s+linear\s+0s\s+(\d+)\s*;/.exec(css);
    expect(m, "syncSpinner animation shorthand").toBeTruthy();
    const totalMs = Number(m![1]) * Number(m![2]);
    const worstPollingMs = SERVING_MAX_POLLS * (3000 + 2000); // partial interval + a slow 2 s response
    expect(totalMs).toBeGreaterThanOrEqual(worstPollingMs);
  });
});
