// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MapTiles } from "../../src/v2/scenes/combat/mapViewport";

const tree = (size: number) => (
  <svg>
    <MapTiles stem="Erangel" base="/b.webp" box={{ x: 0, y: 0, size }} widthPx={1200} />
  </svg>
);

afterEach(cleanup);

describe("map tile load", () => {
  it("caps the whole-map view at 16 tiles plus the base image", () => {
    const { container } = render(tree(1000));
    expect(container.querySelectorAll("image").length).toBe(1 + 16);
  });

  it("keeps a lower underlay level while zoomed in", () => {
    const { container } = render(tree(100));
    expect(container.querySelectorAll("image").length).toBeGreaterThan(2);
  });

  it("keeps the same tile nodes when the zoom level changes, so they do not refade", () => {
    const { container, rerender } = render(tree(900));
    const before = container.querySelector('image[href$="/3/0_0.webp"]');
    expect(before).not.toBeNull();
    rerender(tree(500));
    expect(container.querySelector('image[href$="/3/0_0.webp"]')).toBe(before);
  });
});
