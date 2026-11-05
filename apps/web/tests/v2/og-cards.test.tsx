import { afterEach, describe, expect, it, vi } from "vitest";

import { compareCard } from "@/og/cards/compare";
import { mapCard } from "@/og/cards/map";
import { matchCard } from "@/og/cards/match";
import { partsCard } from "@/og/cards/parts";
import { generateMetadata as compareMeta } from "@/app/[locale]/(armory)/compare/page";
import { generateMetadata as mapMeta } from "@/app/[locale]/(armory)/maps/[map]/page";
import { generateMetadata as matchMeta } from "@/app/[locale]/(armory)/players/[platform]/[playerName]/matches/[matchId]/page";
import { generateMetadata as playerMeta } from "@/app/[locale]/(armory)/players/[platform]/[playerName]/page";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.7" }) }));
import { GET as ogRoute } from "@/app/api/og/[kind]/route";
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

/** A few hot drops on an 8x8 km map (100 m cells), denser at the centre of each. */
function cluster(cx: number, cy: number, peak: number) {
  const out: { x: number; y: number; n: number }[] = [];
  for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) {
    const n = Math.round(peak / (1 + dx * dx + dy * dy));
    if (n > 0) out.push({ x: cx + dx, y: cy + dy, n });
  }
  return out;
}
const mapOverview = {
  map_name: "Baltic_Main", cell_cm: 10000, thin: false,
  sample: { matches: 412, landings: 30120, deaths: 29011, first_at: "2026-10-20T00:00:00Z", last_at: "2026-11-01T00:00:00Z" },
  landings: [...cluster(40, 22, 400), ...cluster(26, 50, 260), ...cluster(55, 60, 180)],
  deaths: [...cluster(41, 23, 120), ...cluster(30, 45, 60)],
  weapons: [
    { damage_causer: "WeapHK416_C", kills: 5120, headshot_kills: 1300, median_distance_m: 28 },
    { damage_causer: "WeapBerylM762_C", kills: 3302, headshot_kills: 900, median_distance_m: 22 },
    { damage_causer: "WeapMini14_C", kills: 1840, headshot_kills: 700, median_distance_m: 74 },
  ],
  kill_distance_median_m: 31, kill_distance_p90_m: 140,
};

const recent = (name: string, rows: [number, number, number][]) => ({
  platform: "steam", player_name: name, state: "ready", match_type: null, game_mode: null, stored_match_count: rows.length, unresolved_match_count: 0,
  matches: rows.map(([placement, kills, damage], i) => ({ match_id: `${name}-${i}`, state: "ready", placement, kills, damage_dealt: damage, map_name: "Baltic_Main", game_mode: "squad" })),
});

const participant = (name: string, team: number, placement: number, kills: number, damage: number) => ({
  account_id: `account.${name}`, player_name: name, placement, weapons: [], team_id: team, kills, damage_dealt: damage, assists: 0, dbnos: 1, headshot_kills: 1, time_survived: 1544,
});
const matchDetail = {
  platform: "steam", match_id: "0f1e2d3c-4b5a-6978-8091-a2b3c4d5e6f7", state: "ready", ended_at: "2026-11-01T12:30:00Z",
  map_name: "Tiger_Main", game_mode: "squad-fpp", duration_seconds: 1820, provenance: null,
  participants: [participant("Tester", 3, 2, 7, 1182), participant("Mate", 3, 2, 2, 410), ...Array.from({ length: 60 }, (_, i) => participant(`P${i}`, 10 + Math.floor(i / 4), 1 + Math.floor(i / 4) + (i >= 4 ? 2 : 0), 0, 0))],
};

const API: Record<string, unknown> = {
  "/api/v1/players/steam/Tester": { platform: "steam", account_id: "account.Tester", player_name: "Tester", state: "ready", discovered_match_count: 4, ready_match_count: 4, partial_match_count: 0 },
  "/api/v1/matches/steam/0f1e2d3c-4b5a-6978-8091-a2b3c4d5e6f7": matchDetail,
  "/api/v1/players/steam/Tester/matches": recent("Tester", [[1, 6, 812], [12, 2, 240], [4, 3, 455], [23, 0, 88]]),
  "/api/v1/players/steam/Rival_Two/matches": recent("Rival_Two", [[8, 1, 300], [3, 4, 610], [15, 1, 190]]),
  "/api/v1/players/kakao/ThirdWheel/matches": recent("ThirdWheel", [[30, 0, 40], [2, 7, 902]]),
  "/api/v1/maps/Baltic_Main": mapOverview,
  "/api/v1/players/steam/Tester/weapons": {
    platform: "steam", player_name: "Tester", state: "ready", pending_match_count: 0, provenance,
    weapons: [weapon("Item_Weapon_HK416_C", 20, 11.4, 0.55), weapon("Item_Weapon_Mini14_C", 9, 14.2, 0.4)],
  },
  "/api/v1/players/steam/Tester/weapons/Item_Weapon_HK416_C/attachments": {
    platform: "steam", player_name: "Tester", weapon_item_id: "Item_Weapon_HK416_C", state: "ready", pending_match_count: 0, provenance,
    attachments: [
      part("Item_Attach_Weapon_Muzzle_AR_MuzzleBrake_C", 16, 9.1),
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
    // production abuse control refuses API calls without the proxy-set client IP
    if (input.headers.get("x-real-ip") !== "203.0.113.7") return Response.json({ detail: { code: "ABUSE_CONTROL_UNAVAILABLE" } }, { status: 503 });
    return path in API ? Response.json(API[path]) : Response.json({ detail: { code: "PLAYER_NOT_FOUND" } }, { status: 404 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

const viaProxy = (url: string | URL) => new Request(url, { headers: { "x-real-ip": "203.0.113.7" } });
const get = (route: (r: Request) => Promise<Response>, query: string) => route(viaProxy(`http://web/api/og/x?${query}`));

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

  it("map: draws the landing and death distribution over the minimap with the top weapons", async () => {
    stubApi();
    for (const layer of ["landings", "deaths"]) {
      const response = await get(mapCard, `map=erangel&layer=${layer}`);
      expect(response.headers.get("cache-control")).toContain("max-age=600");
      await renderPng(`map-${layer}`, response);
    }
    await renderPng("map-en", await get(mapCard, "map=erangel&locale=en"));
  });

  it("map: unknown slugs and maps without collected matches fall back", async () => {
    const calls = stubApi();
    expect((await get(mapCard, "map=atlantis")).headers.get("cache-control")).toBe("public, max-age=60");
    expect((await get(mapCard, "map=..%2F")).headers.get("cache-control")).toBe("public, max-age=60");
    expect(calls).toEqual([]);
    expect((await get(mapCard, "map=sanhok")).headers.get("cache-control")).toBe("public, max-age=60");
  });

  it("compare: lines up recent-match form for 2-4 players and highlights the best value", async () => {
    const calls = stubApi();
    const query = "p=steam:Tester&p=steam:Rival_Two&p=kakao:ThirdWheel";
    await renderPng("compare-3", await get(compareCard, query));
    await renderPng("compare-en", await get(compareCard, `p=steam:Tester&p=steam:Rival_Two&locale=en`));
    expect(calls.every((p) => p.endsWith("/matches") || p.endsWith("/weapons"))).toBe(true);
  });

  it("compare: fewer than two analysed players gives the fallback; invalid names are never looked up", async () => {
    const calls = stubApi();
    expect((await get(compareCard, "p=steam:Tester")).headers.get("cache-control")).toBe("public, max-age=60");
    expect((await get(compareCard, "p=steam:Tester&p=steam:Nobody")).headers.get("cache-control")).toBe("public, max-age=60");
    const before = calls.length;
    await get(compareCard, "p=steam:%3Cx%3E&p=steam:a%20b");
    expect(calls.length).toBe(before);
  });

  it("match: shows the player's placement and totals over the map with the 2D replay tag", async () => {
    const calls = stubApi();
    const q = "platform=steam&name=Tester&match=0f1e2d3c-4b5a-6978-8091-a2b3c4d5e6f7";
    await renderPng("match-ko", await get(matchCard, q));
    await renderPng("match-en", await get(matchCard, `${q}&locale=en`));
    expect(calls.every((p) => p.startsWith("/api/v1/matches/"))).toBe(true);
  });

  it("match: unknown matches, players not in the match and malformed ids fall back", async () => {
    const calls = stubApi();
    expect((await get(matchCard, "platform=steam&name=Nobody&match=0f1e2d3c-4b5a-6978-8091-a2b3c4d5e6f7")).headers.get("cache-control")).toBe("public, max-age=60");
    const before = calls.length;
    expect((await get(matchCard, "platform=steam&name=Tester&match=..%2F..%2Fx")).headers.get("cache-control")).toBe("public, max-age=60");
    expect(calls.length).toBe(before);
  });

  it("every page shell points og:image at a data-backed card and asks for a large preview", async () => {
    stubApi();
    const cases = [
      [await playerMeta({ params: Promise.resolve({ locale: "ko", platform: "steam", playerName: "Tester" }), searchParams: Promise.resolve({ weapon: "Item_Weapon_HK416_C" }) }), partsCard],
      [await mapMeta({ params: Promise.resolve({ locale: "en", map: "erangel" }) }), mapCard],
      [await compareMeta({ params: Promise.resolve({ locale: "ko" }), searchParams: Promise.resolve({ p: ["steam:Tester", "steam:Rival_Two"] }) }), compareCard],
      [await matchMeta({ params: Promise.resolve({ locale: "ko", platform: "steam", playerName: "Tester", matchId: "0f1e2d3c-4b5a-6978-8091-a2b3c4d5e6f7" }) }), matchCard],
    ] as const;
    for (const [meta, route] of cases) {
      expect(meta.openGraph?.siteName).toBe("PUBG Insight");
      expect((meta.twitter as { card?: string } | null)?.card).toBe("summary_large_image");
      const image = (meta.openGraph?.images as { url: string }[])[0]!.url;
      const response = await route(viaProxy(new URL(image, "http://web")));
      expect(response.headers.get("cache-control"), image).toContain("max-age=600");
    }
  });

  it("one route serves every card kind; unknown kinds are 404", async () => {
    stubApi();
    const call = (kind: string, q: string) => ogRoute(viaProxy(`http://web/api/og/${kind}?${q}`), { params: Promise.resolve({ kind }) });
    expect((await call("map", "map=erangel")).headers.get("cache-control")).toContain("max-age=600");
    expect((await call("nope", "")).status).toBe(404);
  });
});
