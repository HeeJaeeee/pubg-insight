// @vitest-environment jsdom
import React from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import ko from "@/messages/ko.json";
import { HomePreview } from "@/v2/scenes/home/HomePreview";

vi.mock("@/motion/v2", async (orig) => ({ ...(await orig<object>()), prefersReducedMotion: () => true }));
vi.mock("@/api/maps", () => ({
  mapOverviewQueryOptions: (k: string) => ({
    queryKey: ["maps", k],
    queryFn: async () => ({
      cell_cm: 10000,
      landings: [{ x: 10, y: 10, n: 50 }, { x: 11, y: 10, n: 3 }, ...Array.from({ length: 20 }, (_, i) => ({ x: 30 + i, y: 30, n: 1 + i }))],
      deaths: [{ x: 20, y: 20, n: 9 }],
    }),
  }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ players: [], events: [] }))));
  vi.stubGlobal("CSS", { escape: (v: string) => v, supports: () => false });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Home preview map-analysis slide", () => {
  it("is the third slide and draws Erangel landing/death cells with per-cell flicker settling on the real opacity", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NextIntlProvider locale="ko" messages={ko}><HomePreview /></NextIntlProvider>
      </QueryClientProvider>,
    );
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "다음 시연" }));
    fireEvent.click(screen.getByRole("button", { name: "다음 시연" }));
    expect(screen.getByText("3 / 3")).toBeTruthy();
    expect(screen.getAllByText("맵 분석").length).toBeGreaterThan(0);
    await waitFor(() => expect(document.querySelectorAll("g[data-layer] rect").length).toBeGreaterThan(0));
    const rects = () => Array.from(document.querySelectorAll<SVGRectElement>("g[data-layer] rect"));
    expect(rects()).toHaveLength(22);
    // busiest cell settles at the top step (0.95); each cell has its own delay/duration
    expect(rects().map((r) => r.style.getPropertyValue("--a"))).toContain("0.95");
    const v = (r: SVGRectElement, k: string) => parseFloat(r.style.getPropertyValue(k));
    // the flicker really varies: opacity stops differ within a cell, and delay is not tied to duration
    const varied = rects().filter((r) => new Set(["--f1", "--f2", "--f3"].map((k) => v(r, k))).size > 1);
    expect(varied.length).toBeGreaterThan(15);
    const byD = [...rects()].sort((a, b) => v(a, "--d") - v(b, "--d")).map((r) => v(r, "--t"));
    expect(byD).not.toEqual([...byD].sort((a, b) => a - b));
    fireEvent.click(screen.getByRole("button", { name: "사망 위치" }));
    expect(rects()).toHaveLength(1);
  });
});

/** A yellow (signal) background without the dark signal ink makes link text unreadable (links inherit light ink). */
describe("yellow buttons keep dark ink", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : p.endsWith(".css") ? [p] : [];
    });
  it("every base rule with a signal background sets signal-ink color", () => {
    const bad: string[] = [];
    for (const f of walk(join(__dirname, "..", "..", "src", "v2"))) {
      const css = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const [sel, body] = [m[1]!.trim(), m[2]!];
        if (/:hover|::|\bspan\b|\bi\b|\.bar|\.swatch|usageBar|\.mark|\.legend|\.anchor/.test(sel)) continue; // fills, not text buttons
        if (/background(-color)?\s*:\s*var\(--v2-signal(-hot)?\)/.test(body) && !/(^|[;\s])color\s*:|--_fg/.test(body)) bad.push(`${f}: ${sel}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("transparent news-art renders get no photo frame", () => {
    const css = readFileSync(join(__dirname, "..", "..", "src", "v2", "foundation", "tokens.css"), "utf8");
    expect(css).toContain(':not([src*="/news-art/Insignia_"]):not([src*="CoverStructDropHandFlare"])');
  });
  it("the link reset does not outrank class rules", () => {
    expect(readFileSync(join(__dirname, "..", "..", "src", "v2", "foundation", "tokens.css"), "utf8")).toContain(":where(.v2-root) a {");
  });
});
