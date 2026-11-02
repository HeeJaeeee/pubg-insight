import { afterEach, describe, expect, it, vi } from "vitest";

import { GET as partsCard } from "@/app/api/og/parts/route";
import { renderPng } from "../helpers/og";

const provenance = { sample_size: 32, valid_match_count: 30, partial_match_count: 2 };
const weapon = (id: string, used: number, place: number | null, top10: number | null) => ({
  provenance, weapon_item_id: id, valid_match_count: 30, usage_match_count: used, usage_rate: used / 30,
  attack_count: 900, hit_count: 300, kills: used, damage: used * 120, average_placement_when_used: place, top10_rate_when_used: top10,
});
const part = (id: string, used: number, place: number | null) => ({
  provenance, weapon_item_id: "Item_Weapon_HK416_C", attachment_item_id: id, attachment_usage_match_count: used,
  weapon_usage_match_count: 20, attachment_usage_rate: used / 20, average_placement_when_used: place, top10_rate_when_used: 0.5,
});

const API: Record<string, unknown> = {
  "/api/v1/players/steam/Tester/weapons": {
    platform: "steam", player_name: "Tester", state: "ready", pending_match_count: 0, provenance,
    weapons: [weapon("Item_Weapon_HK416_C", 20, 11.4, 0.55), weapon("Item_Weapon_Mini14_C", 9, 14.2, 0.4)],
  },
  "/api/v1/players/steam/Tester/weapons/Item_Weapon_HK416_C/attachments": {
    platform: "steam", player_name: "Tester", weapon_item_id: "Item_Weapon_HK416_C", state: "ready", pending_match_count: 0, provenance,
    attachments: [
      part("Item_Attach_Weapon_Muzzle_Compensator_Large_C", 16, 9.1),
      part("Item_Attach_Weapon_Upper_DotSight_01_C", 14, 12.6),
      part("Item_Attach_Weapon_Lower_Foregrip_C", 12, 11.2),
      part("Item_Attach_Weapon_Magazine_ExtendedQuickDraw_Large_C", 18, 10.8),
      part("Item_Attach_Weapon_Stock_AR_Composite_C", 6, 8.0),
    ],
  },
};

function stubApi() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: Request) => {
    const path = new URL(input.url).pathname;
    calls.push(path);
    return path in API ? Response.json(API[path]) : Response.json({ detail: { code: "PLAYER_NOT_FOUND" } }, { status: 404 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

const get = (route: (r: Request) => Promise<Response>, query: string) => route(new Request(`http://web/api/og/x?${query}`));

describe("og cards", () => {
  it("parts: renders the most used gun with its top part per slot from served analytics only", async () => {
    const calls = stubApi();
    for (const locale of ["ko", "en"]) {
      const response = await get(partsCard, `platform=steam&name=Tester&locale=${locale}`);
      expect(response.headers.get("cache-control")).toContain("max-age=600");
      await renderPng(`parts-${locale}`, response);
    }
    expect(calls.every((p) => p.endsWith("/weapons") || p.endsWith("/attachments"))).toBe(true);
  });

  it("parts: falls back to the branded card for unknown players and invalid input, without calling the API for invalid input", async () => {
    const calls = stubApi();
    const unknown = await get(partsCard, "platform=steam&name=Nobody");
    expect(unknown.headers.get("cache-control")).toBe("public, max-age=60");
    await renderPng("parts-unknown", unknown);
    const before = calls.length;
    await get(partsCard, "platform=pc&name=Tester");
    await get(partsCard, "platform=steam&name=%3Cscript%3E");
    expect(calls.length).toBe(before);
  });
});
