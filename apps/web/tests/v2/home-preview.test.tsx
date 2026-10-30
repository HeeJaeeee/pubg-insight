// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import ko from "@/messages/ko.json";
import { HomePreview } from "@/v2/scenes/home/HomePreview";

vi.mock("@/motion/v2", async (orig) => ({ ...(await orig<object>()), prefersReducedMotion: () => true }));

const demoPath = join(__dirname, "..", "..", "public", "demo", "replay-demo.json");
const demo = JSON.parse(readFileSync(demoPath, "utf8")) as {
  players: { player_name: string }[];
  events: { attacker_name: string | null; victim_name: string | null }[];
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(demo))));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("CSS", { escape: (s: string) => s, supports: () => false });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Home preview carousel", () => {
  it("opens on the 2D replay, then the parts stage, and a part opens its analysis dialog", async () => {
    render(<NextIntlProvider locale="ko" messages={ko}><HomePreview /></NextIntlProvider>);
    await act(async () => {});
    expect(screen.getByText("1 / 2")).toBeTruthy();
    expect(screen.getByRole("img", { name: /2D 리플레이 시연/ })).toBeTruthy();
    // demo never links to player pages
    expect(document.querySelector("a[href*='/players/']")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "다음 시연" }));
    expect(screen.getByText("2 / 2")).toBeTruthy();
    const part = () => document.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    fireEvent.click(part());
    // a non-modal card anchored at the part, not a <dialog> modal
    const card = screen.getByRole("dialog");
    expect(document.querySelector("dialog")).toBeNull();
    expect(card.textContent).toContain("장착 시 평균 순위");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(part().getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(part());
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(part());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ships an anonymized demo replay", () => {
    const allowed = /^(YOU|Teammate \d|Player \d{2})$/;
    for (const p of demo.players) expect(p.player_name).toMatch(allowed);
    for (const e of demo.events) {
      if (e.attacker_name) expect(e.attacker_name).toMatch(allowed);
      if (e.victim_name) expect(e.victim_name).toMatch(allowed);
    }
  });
});
