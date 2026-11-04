// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MapOverview } from "@/api/maps";
import ko from "@/messages/ko.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { mapKeyFromSlug, mapSlug } from "@/v2/assets/registry";
import { mapPath } from "@/v2/data/paths";
import { HomeScene } from "@/v2/scenes/home/HomeScene";
import { MapScene, densityStep, plotCells, stepUpperBound } from "@/v2/scenes/maps/MapScene";

vi.mock("@/motion/v2", async (orig) => ({ ...(await orig<object>()), prefersReducedMotion: () => true }));
vi.mock("@/v2/scenes/home/HomePreview", () => ({ HomePreview: () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: (p: React.ComponentProps<"a">) => <a {...p} />, useRouter: () => ({ push() {} }) }));

vi.mock("@/v2/shell/useLoginGate", () => ({ useLoginGate: () => ({ signedIn: true, requireLogin: (run: () => void) => run() }) }));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(cleanup);

const overview = (patch: Partial<MapOverview> = {}): MapOverview => ({
  map_name: "Tiger_Main",
  cell_cm: 10_000,
  thin: false,
  sample: { matches: 120, landings: 30, deaths: 12, first_at: "2026-09-15T12:00:00Z", last_at: "2026-10-30T09:00:00Z" },
  landings: [{ x: 10, y: 20, n: 100 }, { x: 11, y: 20, n: 3 }, { x: 999, y: 20, n: 7 }],
  deaths: [{ x: 40, y: 41, n: 8 }],
  weapons: [{ damage_causer: "WeapHK416_C", kills: 10, headshot_kills: 3, median_distance_m: 85.5 }],
  kill_distance_median_m: 62,
  kill_distance_p90_m: 190,
  ...patch,
});

const ui = (node: React.ReactNode) => <NextIntlProvider locale="ko" messages={ko}>{node}</NextIntlProvider>;

describe("map density math", () => {
  it("steps are log scaled 1..5 and the busiest cell is always the top step", () => {
    expect(densityStep(0, 100)).toBe(0);
    expect(densityStep(1, 100)).toBe(1);
    expect(densityStep(100, 100)).toBe(5);
    expect(densityStep(3, 100)).toBeLessThan(densityStep(30, 100));
    expect(stepUpperBound(5, 100)).toBe(100);
    expect(stepUpperBound(1, 100)).toBeLessThan(stepUpperBound(2, 100));
  });

  it("drops cells outside the map and scales the rest into plot space", () => {
    const world = 816_000;
    const cells = plotCells([{ x: 10, y: 20, n: 5 }, { x: 999, y: 0, n: 1 }, { x: -1, y: 0, n: 1 }], 10_000, world);
    expect(cells).toHaveLength(1);
    expect(cells[0]!.x).toBeCloseTo((10 * 10_000 * 1000) / world, 5);
    expect(cells[0]!.size).toBeCloseTo((10_000 * 1000) / world, 5);
  });

  it("maps lobby keys to URL slugs and back", () => {
    expect(mapSlug("Tiger_Main")).toBe("taego");
    expect(mapKeyFromSlug("Taego")).toBe("Tiger_Main");
    expect(mapKeyFromSlug("range")).toBeNull();
    expect(mapSlug("Range_Main")).toBeNull();
    expect(mapPath("taego")).toBe("/maps/taego");
  });
});

describe("MapScene", () => {
  it("draws landing cells by default, switches to death locations, and keeps the table and basis text", () => {
    const { container } = render(ui(<MapScene mapKey="Tiger_Main" overview={overview()} />));
    expect(container.querySelectorAll("rect[data-step]")).toHaveLength(2); // the off-map cell (x 999) is dropped
    expect(screen.getByText(/120경기 기준/)).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "중앙 거리" })).toBeTruthy();
    expect(screen.getByText("킬 거리 중앙값 62 m")).toBeTruthy();
    expect(screen.getByText("상위 10% 190 m")).toBeTruthy();
    expect(screen.queryByText(/표본 부족/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "사망 위치" }));
    expect(container.querySelectorAll("rect[data-step]")).toHaveLength(1);
    expect(container.querySelector("g[data-layer='deaths']")).toBeTruthy();
    expect(screen.getByRole("button", { name: "사망 위치" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says when the sample is thin, empty, loading or failed", () => {
    const { rerender } = render(ui(<MapScene mapKey="Tiger_Main" overview={overview({ thin: true, sample: { matches: 9, landings: 5, deaths: 2, first_at: null, last_at: null } })} />));
    expect(screen.getByText(/표본 부족/)).toBeTruthy();
    rerender(ui(<MapScene mapKey="Tiger_Main" overview={overview({ thin: true, sample: { matches: 0, landings: 0, deaths: 0 }, landings: [], deaths: [], weapons: [], kill_distance_median_m: null, kill_distance_p90_m: null })} />));
    expect(screen.getByText("아직 수집된 경기가 없습니다.")).toBeTruthy();
    expect(screen.queryByText(/표본 부족/)).toBeNull();
    rerender(ui(<MapScene mapKey="Tiger_Main" overview={undefined} />));
    expect(document.querySelector("[aria-busy]")).toBeTruthy();
    rerender(ui(<MapScene mapKey="Tiger_Main" overview={null} />));
    expect(screen.getByText(/불러오지 못했습니다/)).toBeTruthy();
  });
});

describe("Home map tiles", () => {
  const home = (mapMatches?: Record<string, number>) => ui(<HomeScene searchHref={() => "/"} mapMatches={mapMatches} />);

  it("link to the map page and show the collected-match count when known", () => {
    render(home({ Tiger_Main: 1234 }));
    const link = screen.getByLabelText(/태이고 지도 보기/);
    expect(link.getAttribute("href")).toBe("/maps/taego");
    expect(link.textContent).toContain("1,234경기");
  });

  it("still link when the count list failed", () => {
    render(home(undefined));
    const link = screen.getByLabelText(/에란겔 지도 보기/);
    expect(link.getAttribute("href")).toBe("/maps/erangel");
    expect(link.textContent).not.toContain("경기");
  });
});
