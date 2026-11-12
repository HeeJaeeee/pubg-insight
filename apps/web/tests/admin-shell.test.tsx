// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";

const state = vi.hoisted(() => ({ session: null as unknown, pending: false, path: "/admin/users" }));
vi.mock("@/api/authQuery", () => ({ useAuthSession: () => ({ data: state.session, isPending: state.pending }) }));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: React.ComponentProps<"a">) => <a {...p} />,
  usePathname: () => state.path,
}));
vi.mock("@/v2/shell/SiteHeader", () => ({ SiteHeader: () => <header />, SiteFooter: () => <footer /> }));
vi.mock("@/v2/shell/AccountLinks", () => ({ AccountLinks: () => null }));
vi.mock("@/v2/shell/V2Search", () => ({ V2Search: () => null }));

import { AdminShell } from "@/v2/scenes/admin/AdminShell";

const mount = () =>
  render(
    <NextIntlProvider locale="en" messages={en}>
      <AdminShell>
        <p>page body</p>
      </AdminShell>
    </NextIntlProvider>,
  );

afterEach(() => {
  cleanup();
  state.session = null;
  state.pending = false;
});

describe("admin shell gate", () => {
  it("sends signed-out visitors to login, returning to the current admin path", () => {
    mount();
    expect(screen.getByRole("link", { name: /log in/i }).getAttribute("href")).toBe("/login?next=%2Fadmin%2Fusers");
    expect(screen.queryByText("page body")).toBeNull();
  });
  it("keeps administrators without two-factor out", () => {
    state.session = { session: {}, user: { role: "admin", twoFactorEnabled: false } };
    mount();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("page body")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
  it("shows the menu with the current page marked and the page body for administrators", () => {
    state.session = { session: {}, user: { role: "admin", twoFactorEnabled: true } };
    mount();
    expect(screen.getByText("page body")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Members" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBeNull();
  });
});
