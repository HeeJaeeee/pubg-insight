// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Leaderboard } from "@/api/product";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { HomeHub } from "@/v2/scenes/home/HomeHub";
import en from "@/messages/en.json";
import ko from "@/messages/ko.json";
import { createTranslator } from "next-intl";
import { messageKey } from "@/i18n/messageKey";
import { useTranslations } from "@/i18n/useTranslations";
import GlobalError from "@/app/global-error";
import { renderToStaticMarkup } from "react-dom/server";
import catalog from "@/v2/assets/catalog.generated.json";
import { localePath } from "@/i18n/navigation";
import { socialCallbackURL } from "@/v2/scenes/auth/session";

import { SortHeader } from "@/v2/scenes/detail/sortable";

afterEach(cleanup);

const board = {
  entries: [{ account_id: "a", player_name: "PlayerOne", rank: 1, rank_points: 3000, average_kills: 2, tier: "Diamond", sub_tier: "1" }],
} as Leaderboard;

describe("localized home data hydration", () => {
  it("renders translated leaderboard rows after loading, including changed row counts", () => {
    const view = (data: Leaderboard | undefined) => (
      <NextIntlProvider locale="en" messages={en}>
        <HomeHub leaderboard={{ data, shard: "pc-as", href: "/v2/leaderboards", playerHref: (_, name) => `/v2/players/steam/${name}` }} />
      </NextIntlProvider>
    );
    const result = render(view(undefined));
    result.rerender(view(board));
    expect(screen.getByText("PlayerOne")).toBeTruthy();
    expect(screen.getByText("Avg Kills")).toBeTruthy();
    result.rerender(view({ ...board, entries: [] }));
    expect(screen.queryByText("PlayerOne")).toBeNull();
  });
});

function CopyProbe() {
  const t = useTranslations();
  return <p>{t("리더보드를 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.")}</p>;
}

describe("source-copy translation catalogs", () => {
  it("translates model-defined sortable headers while preserving sort interactions", () => {
    let sorted = "";
    render(<NextIntlProvider locale="en" messages={en}><table><SortHeader columns={[{key:"slot",label:"슬롯",value:()=>0}]} sort={null} onSort={(column)=>{sorted=column.key;}} /></table></NextIntlProvider>);
    screen.getByRole("button", {name:/Slot/}).click();
    expect(sorted).toBe("slot");
    expect(screen.queryByText("슬롯")).toBeNull();
  });
  it("keeps language-switch query and fragment in canonical locale URLs", () => {
    expect(localePath("/v2/compare?p=steam:PlayerOne#compare", "ko")).toBe("/v2/compare?p=steam:PlayerOne#compare");
    expect(localePath("/v2/compare?p=steam:PlayerOne#compare", "en")).toBe("/en/v2/compare?p=steam:PlayerOne#compare");
  });
  it("retains the locale through OAuth return URLs without accepting external next targets", () => {
    expect(socialCallbackURL("/v2/compare?p=steam:PlayerOne", "en")).toBe("/en/v2/welcome?next=%2Fv2%2Fcompare%3Fp%3Dsteam%3APlayerOne");
    expect(socialCallbackURL("https://evil.invalid", "en")).toBe("/en/v2/welcome?next=%2Fv2%2Faccount");
    expect(socialCallbackURL("/v2/account", "ko")).toBe("/v2/welcome?next=%2Fv2%2Faccount");
  });
  it("has English copy for every official Korean weapon and attachment label", () => {
    const t = createTranslator({ locale: "en", messages: en as Record<string, string> });
    const untranslated: string[] = [];
    for (const entry of [...Object.values(catalog.weapons), ...Object.values(catalog.attachments)]) {
      if (!/[가-힣]/.test(entry.name)) continue;
      const key = messageKey(entry.name);
      if (!t.has(key) || /[가-힣]/.test(t(key))) untranslated.push(entry.name);
    }
    expect(untranslated).toEqual([]);
  });
  it("renders the last-resort root boundary even when the locale provider failed", () => {
    expect(() => renderToStaticMarkup(<GlobalError error={new Error("layout failed")} retry={() => {}} />)).not.toThrow();
  });
  it("translates sentences with periods through the real provider", () => {
    render(<NextIntlProvider locale="en" messages={en}><CopyProbe /></NextIntlProvider>);
    expect(screen.getByText("Failed to load leaderboard. Please try again later.")).toBeTruthy();
  });

  it("formats every shipped message without missing arguments or invalid ICU syntax", () => {
    const errors: string[] = [];
    for (const [locale, messages] of Object.entries({ ko, en })) {
      const t = createTranslator({ locale, messages: messages as Record<string, string>, onError: (error) => errors.push(`${locale}: ${error.message}`) });
      for (const [key, value] of Object.entries(messages)) {
        const values = Object.fromEntries([...value.matchAll(/\{(v\d+)(?:\}|,)/g)].map((match) => [match[1], /\{v\d+,/.test(value) ? 1 : "example"]));
        t(key, values);
      }
    }
    expect(errors).toEqual([]);
  });

  it("keeps both locales in sync, including interpolation names", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ko).sort());
    for (const key of Object.keys(ko)) {
      const placeholders = (value: string) => [...value.matchAll(/\{(v\d+)\}/g)].map((m) => m[1]).sort();
      expect(placeholders(en[key as keyof typeof en])).toEqual(placeholders(ko[key as keyof typeof ko]));
    }
    expect(en[messageKey("플레이어 {v0} 닉네임") as keyof typeof en]).toContain("{v0}");
  });
});
