import { describe, expect, it } from "vitest";

import type { PlayerSummary, RecentMatches } from "../../src/api/product";
import { syncStatusOf, type SyncInput } from "../../src/v2/data/syncStatus";

const player = (patch: Partial<PlayerSummary> = {}) =>
  ({ state: "ready", discovered_match_count: 32, ready_match_count: 32, partial_match_count: 0, ...patch }) as PlayerSummary;
const matches = (patch: Partial<RecentMatches> = {}) => ({ state: "ready", unresolved_match_count: 0, matches: [], ...patch }) as unknown as RecentMatches;
const q = <T,>(data: T | undefined, dataUpdateCount = 1, isError = false) => ({ data, isError, dataUpdateCount });

function input(patch: Partial<SyncInput> = {}): SyncInput {
  return { player: q(player()), matches: q(matches()), weapons: q({ pending_match_count: 0 }), modeHistory: null, ...patch };
}

describe("syncStatusOf", () => {
  it("is done when nothing is left to collect", () => {
    expect(syncStatusOf(input())).toBe("done");
  });

  it("is loading while older history for the selected mode keeps arriving", () => {
    expect(syncStatusOf(input({ modeHistory: q(matches({ state: "partial", unresolved_match_count: 5 }), 3) }))).toBe("loading");
  });

  it("is loading while the summary or weapon analysis is still in flight", () => {
    expect(syncStatusOf(input({ player: q(player({ state: "partial", ready_match_count: 20 })) }))).toBe("loading");
    expect(syncStatusOf(input({ weapons: q({ pending_match_count: 2 }) }))).toBe("loading");
    expect(syncStatusOf(input({ modeHistory: q<RecentMatches>(undefined, 0) }))).toBe("loading");
  });

  it("treats a stored snapshot that is merely older as complete", () => {
    expect(syncStatusOf(input({ player: q(player({ state: "stale", ready_match_count: 10 })) }))).toBe("done");
  });

  it("treats permanently partial matches as complete (nothing more will arrive)", () => {
    expect(syncStatusOf(input({ player: q(player({ state: "partial", ready_match_count: 30, partial_match_count: 2 })) }))).toBe("done");
  });

  it("fails when a section errors", () => {
    expect(syncStatusOf(input({ matches: q<RecentMatches>(undefined, 0, true) }))).toBe("failed");
  });

  it("fails instead of spinning forever once polling has stopped with work left", () => {
    expect(syncStatusOf(input({ modeHistory: q(matches({ state: "partial", unresolved_match_count: 5 }), 60) }))).toBe("failed");
    expect(syncStatusOf(input({ weapons: q({ pending_match_count: 3 }, 60) }))).toBe("failed");
  });
});
