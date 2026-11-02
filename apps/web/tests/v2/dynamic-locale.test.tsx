// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTranslator, type TranslationValues } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { messageKey } from "@/i18n/messageKey";
import en from "@/messages/en.json";
import { FormRibbon } from "@/v2/scenes/player/FormRibbon";
import type { FormModel } from "@/v2/model/player";
import { buildCompareRows, type ComparePlayerData } from "@/v2/model/compare";
import { CompareScene } from "@/v2/scenes/compare/CompareScene";
import { kstHourLabel, PubgUsagePanel } from "@/v2/scenes/admin/PubgUsagePanel";
import { pubgUsageQueryKeys, type PubgUsage } from "@/api/pubgUsage";
import { noticeDate } from "@/v2/scenes/notices/NoticesScene";
import { banNoticeRows } from "@/v2/scenes/auth/BannedNotice";

vi.mock("@/motion/v2", () => ({ useSceneEntrance: () => {} }));
afterEach(cleanup);

const player: ComparePlayerData = {
  key: "steam:PlayerOne", platform: "steam", playerName: "PlayerOne",
  season: { game_modes: [{ game_mode: "squad-fpp", rounds_played: 1, time_survived: 125 }] } as never,
  ranked: null, matches: null, mastery: null,
  weapons: { weapons: [{ weapon_item_id: "Item_Weapon_BerylM762_C", usage_match_count: 1, kills: 2, damage: 200 }] } as never,
};

describe("dynamic English display copy", () => {
  it("localizes match accessibility descriptions and placement-band fallbacks", () => {
    const model: FormModel = {
      points: [{ matchId: "match", index: 0, placement: 25, band: "mid", endedAt: null, state: "ready", mapKo: null, modeKo: null, kills: 2, damage: 100 }],
      known: 1, wins: 0, top10Rate: 0, averagePlacement: 25, bestPlacement: 25,
    };
    render(<NextIntlProvider locale="en" messages={en}><FormRibbon model={model} matchHref={() => "/match"} /></NextIntlProvider>);
    expect(screen.getByRole("link", { name: "Time Unknown, #25, 2 kills" })).toBeTruthy();
    expect(screen.getByText("Middle of the Pack")).toBeTruthy();
  });

  it("localizes comparison groups, weapons, and survival-duration cells", () => {
    render(<QueryClientProvider client={new QueryClient()}><NextIntlProvider locale="en" messages={en}><CompareScene players={[player]} loading={[false]} missing={[false]} onAdd={() => {}} onRemove={() => {}} playerHref={() => "/player"} /></NextIntlProvider></QueryClientProvider>);
    expect(screen.getByText("Beryl M762")).toBeTruthy();
    expect(screen.getByText("This Season's Normal Matches")).toBeTruthy();
    expect(screen.getByText("2m 05s")).toBeTruthy();
    expect(buildCompareRows([player], "squad-fpp").find((r) => r.key === "survive")!.format(125)).toBe("2분 05초");
  });

  it("formats notice dates and Korean-time hour buckets in the requested locale", () => {
    expect(noticeDate("2026-09-28T00:00:00Z", "en")).toBe("September 28, 2026");
    expect(kstHourLabel("2026092700", "en")).toBe("9 AM");
    expect(kstHourLabel("2026092700")).toBe("9시");
  });

  it("localizes loaded administrator usage sources, counters, and chart descriptions", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    queryClient.setQueryData<PubgUsage>(pubgUsageQueryKeys.all, {
      available: true, limit_per_minute: 10, interactive_reserve: 3, limit_source: "observed",
      configured_limit_per_minute: 10, override_limit_per_minute: null, observed_limit_per_minute: 10,
      observed_remaining: 4, observed_reset_at: null, observed_at: null, window_used: 6, blocked_seconds: 0,
      hourly: [{ hour: "2026092700", metered: 120, matches: 30, telemetry: 30, throttled: 2 }],
    });
    const { container } = render(<NextIntlProvider locale="en" messages={en}><QueryClientProvider client={queryClient}><PubgUsagePanel /></QueryClientProvider></NextIntlProvider>);
    expect(screen.getByText("Detected Automatically from PUBG Responses, 3 requests reserved for visitors")).toBeTruthy();
    expect(screen.getByText("Maximum 600 requests per hour; 60 match record downloads")).toBeTruthy();
    expect(container.textContent).toContain("9 AM 120 requests, 2 rejected");
    expect(container.textContent).not.toMatch(/[가-힣]/);
    queryClient.clear();
  });

  it("localizes interpolated suspension expiry while preserving the supplied reason", () => {
    const translate = createTranslator({ locale: "en", messages: en as Record<string, string> });
    const t = (text: string, values?: TranslationValues) => translate(messageKey(text), values);
    const rows = banNoticeRows({ reason: "Account review", expiresAt: "2026-10-01T00:00:00.000Z" }, Date.parse("2026-09-30T00:00:00Z"), "en", t);
    expect(rows.reason).toBe("Account review");
    expect(rows.until).toContain("24 hours remaining");
    expect(rows.until).toContain("October 1, 2026");
    expect(rows.until).not.toMatch(/[가-힣]/);
  });
});
