// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { resolveDamageCauser } from "@/v2/assets/registry";
import { NoticeStrip } from "@/v2/scenes/notices/NoticesScene";
import { SiteFooter, SiteHeader } from "@/v2/shell/SiteHeader";

vi.mock("@/i18n/navigation", () => ({
  Link: (p: React.ComponentProps<"a">) => <a {...p} />,
  usePathname: () => "/",
  localePath: (p: string) => p,
}));

afterEach(cleanup);
const ui = (node: React.ReactNode) => <NextIntlProvider locale="ko" messages={ko}>{node}</NextIntlProvider>;

describe("notices in the top bar", () => {
  it("shows 공지사항 in the main menu and no longer in the footer", () => {
    render(ui(<><SiteHeader /><SiteFooter /></>));
    const menu = screen.getByRole("navigation", { name: "주요 메뉴" });
    expect(within(menu).getByRole("link", { name: "공지사항" }).getAttribute("href")).toBe("/notices");
    const legal = screen.getByRole("navigation", { name: "약관 및 정책" });
    expect(within(legal).queryByRole("link", { name: "공지사항" })).toBeNull();
  });

  it("labels the Home strip 공지, pinned or not", () => {
    const notice = { notice_id: "n1", title: "점검 안내", body: "", pinned: true, published_at: "2026-10-30T00:00:00Z" } as never;
    render(ui(<NoticeStrip notice={notice} href="/notices" />));
    expect(screen.getByText("공지")).toBeTruthy();
    expect(screen.queryByText("고정 공지")).toBeNull();
  });
});

describe("weapon icons for the map table", () => {
  it("falls back to the official render when a weapon has no small icon (RPD, JS9)", () => {
    for (const causer of ["WeapRPD_C", "WeapJS9_C", "WeapAUG_C"]) expect(resolveDamageCauser(causer).icon?.src, causer).toBeTruthy();
  });
});
