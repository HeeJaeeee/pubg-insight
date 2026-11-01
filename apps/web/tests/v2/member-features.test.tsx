// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PatchNote } from "@/api/patchNotes";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import ko from "@/messages/ko.json";
import { RankChart } from "@/v2/scenes/account/MemberArchive";
import { weaponPatchAlerts } from "@/v2/scenes/patchnotes/PatchNotesScene";

vi.mock("@/i18n/navigation", () => ({ Link: (p: React.ComponentProps<"a">) => <a {...p} />, useRouter: () => ({ push() {} }) }));
afterEach(cleanup);

const NOW = new Date("2026-10-31T00:00:00Z").getTime();
const note = (version: string, published_on: string, items: string[], direction: "buff" | "nerf"): PatchNote => ({
  news_id: version.replace(".", ""),
  version,
  title: `업데이트 ${version}`,
  source_url: "https://pubg.com/ko/news/1",
  published_on,
  status: "published",
  sections: [],
  changes: [{ group: "g", items, stat: "s", before: "1", after: "2", direction, source_line: "l" }],
  unparsed: [],
});

describe("weapon patch alerts for members", () => {
  const notes = [note("43.1", "2026-10-20T00:00:00Z", ["M249"], "nerf"), note("30.1", "2026-01-01T00:00:00Z", ["Beryl M762"], "buff")];
  const weapons = [
    { weapon_item_id: "Item_Weapon_AK47_C", usage_match_count: 40 }, // used most, never patched
    { weapon_item_id: "Item_Weapon_M249_C", usage_match_count: 12 },
    { weapon_item_id: "Item_Weapon_BerylM762_C", usage_match_count: 9 }, // patched, but older than the 60-day window
  ];

  it("lists only used weapons a recent patch changed, most used first", () => {
    const alerts = weaponPatchAlerts(weapons, notes, 3, NOW);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ weaponId: "Item_Weapon_M249_C", direction: "nerf", version: "43.1", matches: 12 });
  });

  it("is empty without usage or notes", () => {
    expect(weaponPatchAlerts([], notes, 3, NOW)).toEqual([]);
    expect(weaponPatchAlerts(weapons, null, 3, NOW)).toEqual([]);
    expect(weaponPatchAlerts([{ weapon_item_id: "Item_Weapon_M249_C", usage_match_count: 0 }], notes, 3, NOW)).toEqual([]);
  });
});

describe("rank history chart", () => {
  const point = (date: string, rank_point: number | null) => ({ date, game_mode: "squad-fpp", rank_point, tier: "Diamond", sub_tier: "3" });
  const ui = (points: ReturnType<typeof point>[]) => (
    <NextIntlProvider locale="ko" messages={ko}>
      <RankChart points={points} locale="ko" />
    </NextIntlProvider>
  );

  it("draws the line and names the latest value and change", () => {
    const { container } = render(ui([point("2026-10-29", 2500), point("2026-10-30", 2560), point("2026-11-01", 2540)]));
    expect(container.querySelector("path")).toBeTruthy();
    expect(container.querySelectorAll("circle")).toHaveLength(3);
    expect(container.querySelector("figcaption")?.textContent).toContain("2540 RP");
    expect(container.querySelector("figcaption")?.textContent).toContain("▲ 40");
  });

  it("a single day is a dot with its value, not a broken line", () => {
    const { container } = render(ui([point("2026-11-01", 2500)]));
    expect(container.querySelector("path")).toBeNull();
    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(container.querySelector("figcaption")?.textContent).toContain("2500 RP");
  });
});
