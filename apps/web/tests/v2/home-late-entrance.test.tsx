// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import ko from "@/messages/ko.json";
import { HomeScene } from "@/v2/scenes/home/HomeScene";

vi.mock("@/motion/v2", async (orig) => ({ ...(await orig<object>()), prefersReducedMotion: () => true }));
vi.mock("@/v2/scenes/home/HomePreview", () => ({ HomePreview: () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: (p: React.ComponentProps<"a">) => <a {...p} />, useRouter: () => ({ push() {} }) }));

afterEach(cleanup);

describe("Home entrance for late blocks", () => {
  it("reveals the shortcuts that arrive after the first render (signed-in user)", () => {
    const ui = (shortcuts: { label: string; href: string; kind: "default" | "favorite" | "recent" }[]) => (
      <NextIntlProvider locale="ko" messages={ko}>
        <HomeScene searchHref={() => "/"} shortcuts={shortcuts} />
      </NextIntlProvider>
    );
    const { rerender, container } = render(ui([]));
    expect(container.querySelector("ul[aria-label]")).toBeNull();
    rerender(ui([{ label: "Me", href: "/p/me", kind: "default" }]));
    const list = container.querySelector<HTMLElement>('ul[data-v2-enter]')!;
    expect(list).toBeTruthy();
    // without the hook re-running for it, the pre-entrance CSS would keep it at opacity 0 forever
    expect(list.hasAttribute("data-v2-entered")).toBe(true);
  });
});
