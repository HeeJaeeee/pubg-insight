// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import type { ComparePlayerData } from "@/v2/model/compare";
import { CompareScene } from "@/v2/scenes/compare/CompareScene";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";

afterEach(cleanup);

const player: ComparePlayerData = {
  key: "steam:PlayerOne", platform: "steam", playerName: "PlayerOne",
  season: { game_modes: [{ game_mode: "squad-fpp", rounds_played: 1, time_survived: 125 }] } as never,
  ranked: null, matches: null, mastery: null, weapons: null,
};

const show = (rankFailed: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlProvider locale="en" messages={en}>
        <CompareScene players={[player]} loading={[false]} missing={[false]} rankFailed={[rankFailed]} onAdd={() => {}} onRemove={() => {}} playerHref={() => "/p"} />
      </NextIntlProvider>
    </QueryClientProvider>,
  );

describe("compare rank states", () => {
  it("a failed rank lookup is not shown as no rank record", () => {
    show(true);
    expect(screen.getByText("Couldn't load rank info")).toBeTruthy();
    expect(screen.queryByText("No Rank Record")).toBeNull();
  });
  it("no rank data and no failure stays the plain no-record text", () => {
    show(false);
    expect(screen.queryByText("Couldn't load rank info")).toBeNull();
  });
});
