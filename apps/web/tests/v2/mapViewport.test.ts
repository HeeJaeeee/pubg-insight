import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { clampBox, MAP_VIEW, MAX_MAGNIFICATION, tileLevel, tileMeta, visibleTiles, zoomAt } from "../../src/v2/scenes/combat/mapViewport";

describe("map viewport math", () => {
  it("clamps the window inside the map and within the zoom range", () => {
    expect(clampBox({ x: -50, y: 990, size: 200 })).toEqual({ x: 0, y: 800, size: 200 });
    expect(clampBox({ x: 0, y: 0, size: 5000 })).toEqual({ x: 0, y: 0, size: MAP_VIEW });
    expect(clampBox({ x: 500, y: 500, size: 1 }).size).toBe(MAP_VIEW / MAX_MAGNIFICATION);
  });

  it("zooms around a point, keeping it fixed on screen", () => {
    const b = zoomAt({ x: 0, y: 0, size: 1000 }, 2, 250, 250);
    expect(b).toEqual({ x: 125, y: 125, size: 500 });
    // the anchor stays at the same relative position (25%)
    expect((250 - b.x) / b.size).toBeCloseTo(0.25);
  });

  it("picks the tile level that matches the displayed resolution", () => {
    expect(tileLevel({ x: 0, y: 0, size: 1000 }, 256, 5)).toBe(0);
    expect(tileLevel({ x: 0, y: 0, size: 1000 }, 800, 5)).toBe(2); // 800 px → 1024 px level
    expect(tileLevel({ x: 0, y: 0, size: 125 }, 800, 5)).toBe(5); // 8× → 6400 px → 8192 level
    expect(tileLevel({ x: 0, y: 0, size: 125 }, 800, 4)).toBe(4); // capped at the pyramid depth
  });

  it("lists only the tiles inside the window", () => {
    const tiles = visibleTiles({ x: 0, y: 0, size: 500 }, 1);
    expect(tiles.map((t) => t.key)).toEqual(["1/0_0"]);
    expect(visibleTiles({ x: 100, y: 100, size: 500 }, 2)).toHaveLength(9);
  });

  it("ships tile pyramids for every registry map, 8 km maps at full source depth", () => {
    for (const stem of ["Erangel", "Miramar", "Taego", "Vikendi", "Deston", "Rondo"]) expect(tileMeta(stem)?.maxZoom).toBe(5);
    for (const stem of ["Sanhok", "Paramo", "Karakin", "Camp_Jackal", "Haven"]) expect(tileMeta(stem)?.maxZoom).toBe(4);
    expect(tileMeta("Nowhere")).toBeNull();
  });

  it("every indexed pyramid is complete on disk (all levels, every tile)", () => {
    const root = join(__dirname, "..", "..", "public", "assets", "v2", "MapTiles");
    const index = JSON.parse(readFileSync(join(__dirname, "..", "..", "src", "v2", "assets", "map-tiles.generated.json"), "utf8")) as {
      maps: Record<string, { dir: string; maxZoom: number; oid: string }>;
    };
    for (const [stem, m] of Object.entries(index.maps)) {
      expect(m.oid, stem).toMatch(/^[0-9a-f]{64}$/);
      for (let z = 0; z <= m.maxZoom; z++) {
        const files = readdirSync(join(root, m.dir, String(z))).filter((f) => f.endsWith(".webp"));
        expect(files.length, `${stem} z${z}`).toBe(4 ** z);
      }
    }
  });
});
