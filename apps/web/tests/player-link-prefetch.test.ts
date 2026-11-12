import { describe, expect, it } from "vitest";

import { isPlayerHref } from "@/i18n/navigation";

describe("player link prefetch", () => {
  it("matches player pages, with or without a locale prefix, as string or pathname object", () => {
    expect(isPlayerHref("/players/steam/Name")).toBe(true);
    expect(isPlayerHref("/en/players/steam/Name?view=detail")).toBe(true);
    expect(isPlayerHref({ pathname: "/players/steam/Name" })).toBe(true);
  });
  it("leaves every other link prefetching", () => {
    expect(isPlayerHref("/leaderboards")).toBe(false);
    expect(isPlayerHref("/maps/erangel")).toBe(false);
    expect(isPlayerHref("/weapons/players/x")).toBe(false);
    expect(isPlayerHref(undefined)).toBe(false);
  });
});
