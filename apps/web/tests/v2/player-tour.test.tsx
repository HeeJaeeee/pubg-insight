// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { TourLayer } from "@/v2/tour/TourLayer";
import { TOUR_COOKIE, TOUR_STEPS, markTourSeen, progress, holeGeometry, reconcile, resetTour, skipStep, startState, tourSeen } from "@/v2/tour/tour";

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  document.cookie = `${TOUR_COOKIE}=; Max-Age=0; Path=/`;
});

const ids = TOUR_STEPS.map((s) => s.id);

describe("tour step logic", () => {
  it("coming back from a match lands on the parts step; opening a match lands on the combat map", () => {
    expect(TOUR_STEPS[reconcile({ ...startState("p"), step: ids.indexOf("back") }, "player").step]?.id).toBe("part");
    expect(TOUR_STEPS[reconcile({ ...startState("p"), step: ids.indexOf("bar") }, "match").step]?.id).toBe("combat");
  });

  it("skipped steps leave no gap in the counter and the tour ends after the last step", () => {
    let s = { ...startState("p"), step: ids.indexOf("part") };
    s = skipStep(s)!; // part not applicable
    s = skipStep(s)!; // panel not applicable
    expect(TOUR_STEPS[s.step]?.id).toBe("weapon");
    const { index, total } = progress(s);
    expect(total).toBe(TOUR_STEPS.length - 2);
    expect(index).toBe(ids.indexOf("weapon") - 2 + 1);
    expect(skipStep({ ...s, step: TOUR_STEPS.length - 1 })).toBeNull();
  });
});

describe("hole geometry", () => {
  it("a target scrolled partly above the viewport keeps its real bottom edge", () => {
    // panel 1000 tall, 600px of it scrolled off the top: its bottom edge sits at y=400
    const g = holeGeometry({ top: -600, left: 60, width: 1860, height: 1000 }, 2000, 1100);
    expect(g.panes.above.height).toBe(0);
    expect(g.panes.left.top + g.panes.left.height).toBe(404);
    expect(g.panes.below.top).toBe(404);
  });

  it("a target taller than the viewport leaves no bottom pane and nothing past the screen", () => {
    const g = holeGeometry({ top: 300, left: 60, width: 1860, height: 2000 }, 2000, 1100);
    expect(g.panes.below.top).toBe(1100);
    expect(g.panes.left.top + g.panes.left.height).toBe(1100);
  });

  it("a target below the fold dims the whole screen", () => {
    const g = holeGeometry({ top: 1500, left: 60, width: 500, height: 200 }, 2000, 1100);
    expect(g.panes.above.height).toBe(1100);
    expect(g.panes.left.height).toBe(0);
  });
});

function page(withToggle = true) {
  return render(
    <NextIntlProvider locale="en" messages={en}>
      {withToggle ? <nav data-v2-tour="view-toggle">toggle</nav> : null}
      <TourLayer page="player" player="p" />
    </NextIntlProvider>,
  );
}

describe("TourLayer", () => {
  it("shows the first step, advances with Next, and Skip writes the cookie", async () => {
    page();
    await waitFor(() => expect(screen.getByText("Two modes")).toBeTruthy());
    expect(screen.getByText("1 / 9")).toBeTruthy();
    expect(tourSeen()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(tourSeen()).toBe(true);
    expect(screen.queryByText("Two modes")).toBeNull();
  });

  it("bolds the marked words and breaks the line where the copy says so", async () => {
    const { container } = page();
    await waitFor(() => expect(screen.getByText("Two modes")).toBeTruthy());
    const body = container.ownerDocument.querySelector("p")!;
    expect([...body.querySelectorAll("strong")].map((e) => e.textContent)).toEqual(["Analysis", "Detailed Stats"]);
    expect(body.querySelectorAll("br")).toHaveLength(1);
    expect(body.textContent).not.toContain("**");
  });

  it("the dark area is covered by click-swallowing panes while the highlighted element stays free", async () => {
    page();
    await waitFor(() => expect(screen.getByText("Two modes")).toBeTruthy());
    const panes = document.querySelectorAll('[class*="pane"]');
    expect(panes).toHaveLength(4);
    expect(document.querySelector('[class*="hole"]')).toBeTruthy();
  });

  it("keeps the hole on the live target when the page swaps the target node", async () => {
    const rect = (top: number) => ({ top, left: 10, width: 100, height: 50, right: 110, bottom: top + 50, x: 10, y: top, toJSON() {} }) as DOMRect;
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return rect(Number(this.getAttribute("data-top") ?? 0));
    });
    const host = document.createElement("div");
    const nav = document.createElement("nav");
    nav.setAttribute("data-v2-tour", "view-toggle");
    nav.setAttribute("data-top", "100");
    host.append(nav);
    document.body.append(host);
    page(false);
    await waitFor(() => expect(screen.getByText("Two modes")).toBeTruthy());
    const hole = () => document.querySelector<HTMLElement>('[class*="hole"]')!;
    await waitFor(() => expect(hole().style.top).toBe("96px"));
    const next = document.createElement("nav");
    next.setAttribute("data-v2-tour", "view-toggle");
    next.setAttribute("data-top", "300");
    nav.replaceWith(next);
    await waitFor(() => expect(hole().style.top).toBe("296px"), { timeout: 2000 });
    spy.mockRestore();
    host.remove();
  });

  it("a click outside the highlighted element and the card never reaches the page", async () => {
    let outside = 0;
    let inside = 0;
    const out = document.createElement("button");
    out.addEventListener("click", () => outside++);
    document.body.append(out);
    const { container } = page();
    container.querySelector("nav")!.addEventListener("click", () => inside++);
    await waitFor(() => expect(screen.getByText("Two modes")).toBeTruthy());
    fireEvent.click(out);
    expect(outside).toBe(0);
    fireEvent.click(container.querySelector("nav")!);
    expect(inside).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(tourSeen()).toBe(true);
    fireEvent.click(out);
    expect(outside).toBe(1);
    out.remove();
  });

  it("resetTour re-arms a tour that was finished", () => {
    markTourSeen();
    expect(tourSeen()).toBe(true);
    resetTour();
    expect(tourSeen()).toBe(false);
  });

  it("draws nothing when the cookie says the tour was already seen", async () => {
    document.cookie = `${TOUR_COOKIE}=v1; Path=/`;
    page();
    await new Promise((r) => setTimeout(r, 400));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a step whose target never appears is skipped", async () => {
    sessionStorage.setItem("pi_tour_state", JSON.stringify({ player: "p", step: TOUR_STEPS.findIndex((s) => s.id === "done"), skipped: [] }));
    page(false);
    // the nameplate target is missing: after the wait the tour ends and records the cookie
    await waitFor(() => expect(tourSeen()).toBe(true), { timeout: 8000 });
  }, 12000);
});
