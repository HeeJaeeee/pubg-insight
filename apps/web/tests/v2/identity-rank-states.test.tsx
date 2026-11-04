// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { IdentityScene } from "@/v2/scenes/player/IdentityScene";

const empty = { modes: [], primaryKey: null, lifetime: null };
const show = (rankFailed?: boolean) =>
  render(
    <NextIntlProvider locale="en" messages={en}>
      <IdentityScene playerName="p" platform="steam" model={empty} rankFailed={rankFailed} />
    </NextIntlProvider>,
  );

describe("identity rank states after a season reset", () => {
  it("no active mode still shows the Unranked insignia", () => {
    const { container } = show();
    expect(container.querySelector("img")?.getAttribute("src")).toMatch(/Unranked/);
  });

  it("a failed rank lookup shows the failure and no guessed insignia", () => {
    const { container } = show(true);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Couldn't load rank info")).toBeTruthy();
  });
});
