// @vitest-environment jsdom
import React, { useState } from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { boxToViewBox, useMapViewport } from "@/v2/scenes/combat/mapViewport";

afterEach(cleanup);
// jsdom has neither PointerEvent nor layout
class TestPointerEvent extends MouseEvent {
  pointerId: number;
  pointerType = "mouse";
  constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
  }
}
(globalThis as { PointerEvent?: unknown }).PointerEvent = TestPointerEvent;
// give the map a 500 px square
//: give the map a 500 px square
Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 500, bottom: 500, width: 500, height: 500, toJSON() {} });

/** Map page shape: the <svg> only mounts after the data arrives, i.e. after the hook first ran. */
function LateMap({ ready }: { ready: boolean }) {
  const viewport = useMapViewport();
  return ready ? <svg data-testid="map" viewBox={boxToViewBox(viewport.box)} {...viewport.bind} /> : <p>loading</p>;
}
function Host() {
  const [ready, setReady] = useState(false);
  return (
    <>
      <button onClick={() => setReady(true)}>go</button>
      <LateMap ready={ready} />
    </>
  );
}

describe("map viewport with a late-mounted svg", () => {
  it("wheel zoom and drag pan work once the svg appears", () => {
    const { getByText, getByTestId } = render(<Host />);
    fireEvent.click(getByText("go"));
    const svg = getByTestId("map");
    const before = svg.getAttribute("viewBox");
    fireEvent.wheel(svg, { deltaY: -300, clientX: 10, clientY: 10 });
    const zoomed = svg.getAttribute("viewBox");
    expect(zoomed).not.toBe(before);
    act(() => {
      fireEvent.pointerDown(svg, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(svg, { pointerId: 1, clientX: 60, clientY: 60 });
      fireEvent.pointerUp(svg, { pointerId: 1 });
    });
    expect(svg.getAttribute("viewBox")).not.toBe(zoomed);
  });
});
