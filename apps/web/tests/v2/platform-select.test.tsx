/**
 * @vitest-environment jsdom
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "../helpers/render";
import React, { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

import { PlatformSelect } from "../../src/v2/shell/PlatformSelect";
import { PLATFORMS, platformOption } from "../../src/v2/shell/platforms";

const PUBLIC = join(__dirname, "..", "..", "public");

function Harness({ initial = "steam" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <span id="lbl">플랫폼</span>
      <PlatformSelect id="p" labelId="lbl" value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("platform select", () => {
  it("offers Steam, Kakao, Xbox, PlayStation (no Stadia), each with a local official mark", () => {
    expect(PLATFORMS.map((p) => p.value)).toEqual(["steam", "kakao", "xbox", "psn"]);
    for (const p of PLATFORMS) expect(existsSync(join(PUBLIC, p.mark.split("?")[0]!)), p.value).toBe(true);
    expect(platformOption("stadia").value).toBe("steam");
  });

  it("is a labelled select-only combobox operable by keyboard", () => {
    render(<Harness />);
    const combo = screen.getByRole("combobox", { name: "플랫폼" });
    expect(combo).toHaveProperty("textContent", "Steam");
    expect(combo.getAttribute("aria-expanded")).toBe("false");

    fireEvent.keyDown(combo, { key: "ArrowDown" });
    expect(combo.getAttribute("aria-expanded")).toBe("true");
    const options = screen.getAllByRole("option", { hidden: true });
    expect(options.map((o) => o.textContent)).toEqual(["Steam", "Kakao", "Xbox", "PlayStation"]);
    expect(combo.getAttribute("aria-activedescendant")).toBe(options[0]!.id);

    fireEvent.keyDown(combo, { key: "ArrowDown" });
    fireEvent.keyDown(combo, { key: "ArrowDown" });
    expect(combo.getAttribute("aria-activedescendant")).toBe(options[2]!.id);
    fireEvent.keyDown(combo, { key: "Enter" });
    expect(screen.getByTestId("value").textContent).toBe("xbox");
    expect(combo.getAttribute("aria-expanded")).toBe("false");
    expect(options[2]!.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(combo, { key: "End" });
    fireEvent.keyDown(combo, { key: "Escape" });
    expect(screen.getByTestId("value").textContent).toBe("xbox");
  });

  it("selects by pointer", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("combobox", { name: "플랫폼" }));
    fireEvent.click(screen.getByRole("option", { name: "Kakao", hidden: true }));
    expect(screen.getByTestId("value").textContent).toBe("kakao");
  });
});
