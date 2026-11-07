// @vitest-environment jsdom
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import ko from "@/messages/ko.json";
import { FavoriteChips } from "@/v2/shell/FavoriteChips";

vi.mock("@/api/authQuery", () => ({ useAuthSession: () => ({ data: { session: { id: "s" } } }) }));
vi.mock("@/api/account", () => ({
  favoritesQueryOptions: () => ({
    queryKey: ["fav"],
    queryFn: async () => ({ items: [{ platform: "steam", player_name: "Alpha" }, { platform: "kakao", player_name: "Beta" }] }),
  }),
}));
afterEach(cleanup);

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}><NextIntlProvider locale="ko" messages={ko}>{ui}</NextIntlProvider></QueryClientProvider>);

describe("FavoriteChips", () => {
  it("lists favorites, picks one with a tap and disables the ones already used", async () => {
    const onPick = vi.fn();
    wrap(<FavoriteChips onPick={onPick} picked={[{ platform: "kakao", playerName: "beta" }]} />);
    const alpha = await waitFor(() => screen.getByRole("button", { name: "Alpha" }));
    fireEvent.click(alpha);
    expect(onPick).toHaveBeenCalledWith({ platform: "steam", playerName: "Alpha" });
    expect((screen.getByRole("button", { name: "Beta" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("taps a picked favorite again to unpick it", async () => {
    const onUnpick = vi.fn();
    wrap(<FavoriteChips onPick={vi.fn()} onUnpick={onUnpick} picked={[{ platform: "kakao", playerName: "beta" }]} />);
    const beta = await waitFor(() => screen.getByRole("button", { name: "Beta" }));
    expect((beta as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(beta);
    expect(onUnpick).toHaveBeenCalledWith({ platform: "kakao", playerName: "Beta" });
  });
});
