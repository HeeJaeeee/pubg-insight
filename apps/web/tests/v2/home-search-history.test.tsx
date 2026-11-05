// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import ko from "@/messages/ko.json";
import en from "@/messages/en.json";
import { HomeScene, type HomeShortcut } from "@/v2/scenes/home/HomeScene";
import { NoticesScene, noticeDate } from "@/v2/scenes/notices/NoticesScene";

vi.mock("@/motion/v2", () => ({ useSceneEntrance: () => {} }));
vi.mock("@/v2/scenes/home/HomePreview", () => ({ HomePreview: () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: (p: React.ComponentProps<"a">) => <a {...p} />, useRouter: () => ({ push() {} }) }));
afterEach(cleanup);

const history: HomeShortcut[] = Array.from({ length: 25 }, (_, i) => ({ kind: "recent", label: `Recent_${i}`, href: `/players/steam/Recent_${i}` }));
const shortcuts: HomeShortcut[] = [{ kind: "default", label: "Default", href: "/players/steam/Default" }, { kind: "favorite", label: "Favorite", href: "/players/steam/Favorite" }, ...history];
const home = () => render(<NextIntlProvider locale="ko" messages={ko}><HomeScene searchHref={() => "/"} shortcuts={shortcuts} /></NextIntlProvider>);

describe("home search history", () => {
  it("keeps default and favorites on separate rows and recent names hidden until focus", () => {
    home();
    expect(within(screen.getByRole("list", { name: "기본" })).getByRole("link").textContent).toContain("Default");
    expect(within(screen.getByRole("list", { name: "즐겨찾기" })).getByRole("link").textContent).toContain("Favorite");
    expect(screen.queryByText("Recent_0")).toBeNull();
    fireEvent.focus(screen.getByLabelText("PUBG 닉네임"));
    const list = screen.getByRole("list", { name: "최근 검색" });
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(20);
    expect(links[0].getAttribute("href")).toBe(history[0].href);
    expect(links[19].textContent).toContain("Recent_19");
  });
  it("supports keyboard traversal, escape and reopening with a click", () => {
    home();
    const input = screen.getByLabelText("PUBG 닉네임");
    input.focus();
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    const links = within(screen.getByRole("list", { name: "최근 검색" })).getAllByRole("link");
    expect(document.activeElement).toBe(links[0]);
    fireEvent.keyDown(links[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(links[1]);
    fireEvent.keyDown(links[1], { key: "Escape" });
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole("list", { name: "최근 검색" })).toBeNull();
    fireEvent.click(input);
    expect(screen.getByRole("list", { name: "최근 검색" })).toBeTruthy();
    fireEvent.blur(input, { relatedTarget: document.body });
    expect(screen.queryByRole("list", { name: "최근 검색" })).toBeNull();
  });
});

describe("notices language availability", () => {
  it("uses the same Korean calendar day on UTC servers and client browsers", () => {
    expect(noticeDate("2026-11-05T18:00:00Z", "en")).toBe("November 6, 2026");
  });
  it("explains Korean-only notice content on the English page, including loading", () => {
    render(<NextIntlProvider locale="en" messages={en}><NoticesScene notices={undefined} /></NextIntlProvider>);
    expect(screen.getByText("Notices are available in Korean only.")).toBeTruthy();
  });
  it("does not add the English-only warning to Korean notices", () => {
    render(<NextIntlProvider locale="ko" messages={ko}><NoticesScene notices={[]} /></NextIntlProvider>);
    expect(screen.queryByText("Notices are available in Korean only.")).toBeNull();
  });
});
