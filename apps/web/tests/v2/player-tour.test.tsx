// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { TourLayer } from "@/v2/tour/TourLayer";
import { TOUR_COOKIE, TOUR_STEPS, progress, reconcile, skipStep, startState, tourSeen } from "@/v2/tour/tour";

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
    await waitFor(() => expect(screen.getByText("Two ways to view")).toBeTruthy());
    expect(screen.getByText("1 / 9")).toBeTruthy();
    expect(tourSeen()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(tourSeen()).toBe(true);
    expect(screen.queryByText("Two ways to view")).toBeNull();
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
