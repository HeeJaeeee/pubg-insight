// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
const navigation = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.path }));
vi.mock("@/app/[locale]/(armory)/turnstile-widget", () => ({ TurnstileWidget: ({ onToken }: { onToken: (token: string) => void }) => <button onClick={() => onToken("cf-token")}>Verify</button> }));
import { HumanVerification } from "@/ui/HumanVerification";
import { fetchWithHumanVerification } from "@/api/humanVerification";

const Wrapped = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;

beforeEach(() => {
  vi.useFakeTimers();
  HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.show = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(async () => { await act(async () => vi.advanceTimersByTimeAsync(100_000)); cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const input = (name: string) => new Request(`https://pubginsight.com/api/v1/players/steam/${name}`);
const denied = async () => new Response("{}", { status: 428 });

it("removes an expired request from the dialog queue", async () => {
  render(<Wrapped><HumanVerification /></Wrapped>);
  let result!: Promise<Response>;
  await act(async () => { result = fetchWithHumanVerification(input("Timeout"), denied); });
  expect(document.querySelector("dialog")?.open).toBe(true);
  await act(async () => vi.advanceTimersByTimeAsync(90_000));
  expect((await result).status).toBe(428);
  expect(document.querySelector("dialog")?.open).toBe(false);
});

it("does not remove the next request when a canceled verification completes late", async () => {
  let complete!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { complete = resolve; })));
  render(<Wrapped><HumanVerification /></Wrapped>);
  await act(async () => {
    void fetchWithHumanVerification(input("Canceled"), denied);
    void fetchWithHumanVerification(input("Next"), denied);
  });
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(screen.getByText("Cancel"));
  await act(async () => complete(Response.json({ grant: "a".repeat(64), expires: Date.now()/1000 + 600 })));
  expect(document.querySelector("dialog")?.open).toBe(true);
});

it("cancels obsolete checks when navigating to another page", async () => {
  const view = render(<Wrapped><HumanVerification /></Wrapped>);
  let result!: Promise<Response>;
  await act(async () => { result = fetchWithHumanVerification(input("Navigation"), denied); });
  expect(document.querySelector("dialog")?.open).toBe(true);
  navigation.path = "/notices";
  view.rerender(<Wrapped><HumanVerification /></Wrapped>);
  expect(document.querySelector("dialog")?.open).toBe(false);
  expect((await result).status).toBe(428);
});

it("spends a token solved while searching without waiting for a new challenge", async () => {
  const verify = vi.fn(async () => Response.json({ grant: "b".repeat(64), expires: Date.now() / 1000 + 600 }));
  vi.stubGlobal("fetch", verify);
  render(<Wrapped><form data-pubg-search><input aria-label="name" /></form><HumanVerification /></Wrapped>);
  fireEvent.focusIn(screen.getByLabelText("name"));
  fireEvent.click(screen.getByText("Verify")); // hidden widget solved ahead of time
  let result!: Promise<Response>;
  await act(async () => { result = fetchWithHumanVerification(input("Warm"), async (r) => r.headers.get("x-pubg-grant") ? new Response("{}") : new Response("{}", { status: 428 })); });
  await act(async () => vi.advanceTimersByTimeAsync(0));
  expect(verify).toHaveBeenCalledTimes(1);
  expect((await result).status).toBe(200);
  expect(document.querySelector("dialog")?.open).toBe(false);
});

it("solves unseen and only shows the dialog when it fails or takes too long", async () => {
  render(<Wrapped><HumanVerification /></Wrapped>);
  await act(async () => { void fetchWithHumanVerification(input("Quiet"), denied); });
  const dialog = document.querySelector("dialog")!;
  expect(dialog.open).toBe(true);
  expect(dialog.hasAttribute("data-quiet")).toBe(true);
  await act(async () => vi.advanceTimersByTimeAsync(10_000));
  expect(dialog.hasAttribute("data-quiet")).toBe(false);
});

it("is also armed by pointing at a player link", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ grant: "c".repeat(64), expires: Date.now() / 1000 + 600 })));
  render(<Wrapped><a href="/players/steam/x">x</a><HumanVerification /></Wrapped>);
  fireEvent.pointerOver(screen.getByText("x"));
  fireEvent.click(screen.getByText("Verify"));
  await act(async () => { void fetchWithHumanVerification(input("Hover"), denied); });
  expect(document.querySelector("dialog")?.hasAttribute("data-quiet")).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
});
