import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { deathTimesOf, playerStateAt } from "../../src/v2/scenes/combat/ReplayView";

describe("home demo replay", () => {
  const demo = JSON.parse(readFileSync("public/demo/replay-demo.json", "utf8"));
  const me = demo.players.find((p: { account_id: string }) => p.account_id === demo.account_id);

  it("lists every death and has no corpse or re-deploy samples between death and revival", () => {
    expect(me.death_times).toHaveLength(2);
    const [first] = me.death_times as number[];
    const revival = (me.route as { t: number }[]).find((r) => r.t > first! + 10)!.t;
    expect(revival).toBeGreaterThan(first! + 100);
    const mid = playerStateAt(me.route, deathTimesOf(me), (first! + revival) / 2);
    expect(mid.dead).toBe(true);
    expect(playerStateAt(me.route, deathTimesOf(me), revival + 5).dead).toBe(false);
  });
});
