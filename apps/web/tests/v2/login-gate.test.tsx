// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";

const push = vi.fn();
let session: { session: object } | null = null;
vi.mock("@/api/authQuery", () => ({ useAuthSession: () => ({ data: session }) }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/players/steam/p", Link: "a" }));

import { ShareActions } from "@/v2/shell/ShareActions";
import { LoginPrompt } from "@/v2/shell/LoginPrompt";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
});
afterEach(() => {
  cleanup();
  push.mockReset();
  session = null;
});

const show = () =>
  render(
    <NextIntlProvider locale="en" messages={en}>
      <ShareActions imageHref="/api/og/parts?x=1" />
      <LoginPrompt />
    </NextIntlProvider>,
  );

describe("member-only buttons stay visible and lead guests to login", () => {
  it("guest: Save Image asks first, then the button opens the login page that returns here", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    expect(push).not.toHaveBeenCalled();
    expect(document.querySelector("dialog")?.open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Go to sign in" }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(String(push.mock.calls[0]?.[0])).toMatch(/^\/login\?next=/);
  });

  it("guest: the X closes the prompt without leaving", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Save image" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.querySelector("dialog")?.open).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});
