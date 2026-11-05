// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { AccountScene } from "@/v2/scenes/account/AccountScene";
import { MatchScene } from "@/v2/scenes/match/MatchScene";
import { WeaponTable } from "@/v2/scenes/detail/WeaponTables";
import { buildLoadout } from "@/v2/model/player";
import type { Leaderboard, MatchDetail, WeaponAnalyticsCollection } from "@/api/product";
import { LeaderboardScene } from "@/v2/scenes/leaderboard/LeaderboardScene";
import { accountQueryKeys } from "@/api/queryKeys";
import { useTranslations } from "@/i18n/useTranslations";
import WelcomePage from "@/app/[locale]/(armory)/welcome/page";
import en from "@/messages/en.json";
import ko from "@/messages/ko.json";

const { router } = vi.hoisted(() => ({ router: { replace: vi.fn(), push: vi.fn() } }));
vi.mock("@/i18n/navigation", async (original) => ({ ...await original<object>(), useRouter: () => router, usePathname: () => "/welcome" }));
vi.mock("next/navigation", async (original) => ({ ...await original<object>(), useSearchParams: () => new URLSearchParams(), usePathname: () => "/en/welcome" }));
vi.mock("@/motion/v2", () => ({ useSceneEntrance: () => {} }));
vi.mock("@/auth/client", () => ({ authClient: {
  getSession: vi.fn(async () => ({ data: { session: { id: "session" }, user: { id: "user", name: "Example Player", email: "example@example.test", emailVerified: true, createdAt: "2026-09-01T06:00:00Z", role: "user", twoFactorEnabled: false, termsVersion: "1.0" } } })),
  listSessions: vi.fn(async () => ({ data: [{ id: "session", token: "fixture", userAgent: null, ipAddress: null, createdAt: "2026-09-01T06:00:00Z" }] })),
  listAccounts: vi.fn(async () => ({ data: [{ id: "credential", providerId: "credential", accountId: "user" }, { id: "kakao", providerId: "kakao", accountId: "fixture" }] })),
} }));
afterEach(cleanup);
const clients: QueryClient[] = [];
afterEach(() => { clients.forEach((client) => client.clear()); clients.length = 0; });
function account() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  clients.push(client);
  client.setQueryData(accountQueryKeys.preferences(), { theme_mode: "system", default_player: null });
  for (const key of [accountQueryKeys.favorites(), accountQueryKeys.history(), accountQueryKeys.comparisons()]) client.setQueryData(key, { items: [] });
  return render(<NextIntlProvider locale="en" messages={en}><QueryClientProvider client={client}><AccountScene /></QueryClientProvider></NextIntlProvider>);
}
const match: MatchDetail = {
  platform: "steam", match_id: "fixture", state: "ready", ended_at: "2026-09-01T06:00:00Z", provenance: null,
  participants: [{ account_id: "account.player", player_name: "ExamplePlayer", placement: 3, weapons: [{ weapon_item_id: "Item_Weapon_HK416_C", kills: 0, damage: 476 }] }],
};
const provenance = { sample_size: 3, valid_match_count: 3, partial_match_count: 0, window_start: null, window_end: null, updated_at: "2026-09-01T06:00:00Z", parser_version: "fixture", metric_definition_version: "fixture" };
const weapons: WeaponAnalyticsCollection = {
  platform: "steam", player_name: "ExamplePlayer", state: "ready", pending_match_count: 0, provenance,
  weapons: [{ weapon_item_id: "Item_Weapon_HK416_C", valid_match_count: 3, usage_match_count: 3, usage_rate: 1, attack_count: 30, hit_count: 12, kills: 0, damage: 476, average_placement_when_used: 3, top10_rate_when_used: 1, provenance }],
};
function CountProbe({ count }: { count: number }) { const t = useTranslations(); return <p>{t("{v0}경기", { v0: count })}</p>; }

describe("English account and numeric display", () => {
  it("translates every authenticated account shortcut and keeps anchor destinations", async () => {
    account();
    const nav = await screen.findByRole("navigation", { name: "Account Menu" });
    expect(within(nav).getByRole("link", { name: "Profile" }).getAttribute("href")).toBe("#profile");
    expect(within(nav).getByRole("link", { name: "My Player" }).getAttribute("href")).toBe("#players");
    expect(nav.textContent).not.toMatch(/[가-힣]/);
  });
  it("translates provider names, device fallbacks, dates and connection accessibility names", async () => {
    const { container } = account();
    await screen.findByRole("navigation", { name: "Account Menu" });
    expect(within(screen.getByRole("region", { name: "Login Connections" })).getByText("Kakao")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect Google" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/[가-힣]/);
    expect(screen.getByText("Terms agreed on")).toBeTruthy();
    expect(screen.getByText("Joined on")).toBeTruthy();
    expect(screen.queryByText("Terms of Service 1.0")).toBeNull();
  });
  it("separates weapon statistic labels from zero kills and damage values", () => {
    render(<NextIntlProvider locale="en" messages={en}><MatchScene match={match} playerName="ExamplePlayer" accountId="account.player" backHref="/players/steam/ExamplePlayer" weaponHref={() => "/players/steam/ExamplePlayer"} combat={null} /></NextIntlProvider>);
    const weapon = screen.getByRole("link", { name: /M416/ });
    expect(within(weapon).getByText("Kills").textContent).toBe("Kills 0");
    expect(within(weapon).getByText("Damage Dealt").textContent).toBe("Damage Dealt 476");
  });
  it("separates match counts from English units in the detail table", () => {
    render(<NextIntlProvider locale="en" messages={en}><WeaponTable weapons={buildLoadout(weapons).combat} selectedId={null} onSelect={() => {}} /></NextIntlProvider>);
    expect(screen.getByText("3 matches")).toBeTruthy();
    expect(screen.queryByText("3Match")).toBeNull();
  });
  it("separates podium average-kill labels from decimal values", () => {
    const board: Leaderboard = { shard: "pc-as", season_id: "fixture", game_mode: "squad-fpp", updated_at: "2026-09-01T06:00:00Z", entries: [{ account_id: "account.fixture", player_name: "ExamplePlayer", rank: 1, rank_points: 3000, average_kills: 1.81 }] };
    render(<NextIntlProvider locale="en" messages={en}><LeaderboardScene data={board} shard="pc-as" onChange={() => {}} playerHref={() => "/players/steam/ExamplePlayer"} /></NextIntlProvider>);
    expect(within(screen.getByRole("list", { name: "Top 3" })).getByText("Avg Kills 1.81")).toBeTruthy();
  });
  it.each([[1,"1 match"],[3,"3 matches"],[1234,"1,234 matches"]])("formats English match count %s", (count, text) => {
    render(<NextIntlProvider locale="en" messages={en}><CountProbe count={count as number} /></NextIntlProvider>);
    expect(screen.getByText(text)).toBeTruthy();
  });
  it("keeps Korean count units attached and formatted", () => {
    render(<NextIntlProvider locale="ko" messages={ko}><CountProbe count={1234} /></NextIntlProvider>);
    expect(screen.getByText("1,234경기")).toBeTruthy();
  });
  it.each(["outdated", "new"])("translates the %s consent screen without Korean dates or name suffixes", async (state) => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    clients.push(client);
    client.setQueryData(["auth", "session"], { session: { id: "fixture" }, user: { name: "Example Player", termsVersion: state === "outdated" ? "old" : null, ageConfirmed: false } });
    const { container } = render(<NextIntlProvider locale="en" messages={en}><QueryClientProvider client={client}><WelcomePage /></QueryClientProvider></NextIntlProvider>);
    const main = container.querySelector("main")!;
    expect(main.textContent).not.toMatch(/[가-힣]/);
    expect(within(main).getByRole("checkbox", { name: "[Required] I agree to Terms of Service" })).toBeTruthy();
    if (state === "outdated") expect(within(main).getByText(/October 1, 2026/)).toBeTruthy();
    else expect(within(main).getByRole("heading", { name: "Welcome, Example Player" })).toBeTruthy();
  });
});
