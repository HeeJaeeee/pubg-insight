// @vitest-environment jsdom
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";

const api = vi.hoisted(() => ({ fetch: vi.fn(), start: vi.fn(), end: vi.fn(), session: { current: null as unknown } }));
vi.mock("@/api/authQuery", () => ({ useAuthSession: () => ({ data: api.session.current, isPending: false }) }));
vi.mock("@/api/maintenance", async (orig) => ({ ...(await orig<object>()), fetchMaintenance: api.fetch, startMaintenance: api.start, endMaintenance: api.end }));
vi.mock("@/i18n/navigation", () => ({ Link: (p: React.ComponentProps<"a">) => <a {...p} /> }));

import { MaintenanceAdmin } from "@/v2/scenes/admin/MaintenanceAdmin";

const adminSession = { session: {}, user: { role: "admin", twoFactorEnabled: true } };
const off = { enabled: false };
const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlProvider locale="en" messages={en}>
        <MaintenanceAdmin />
      </NextIntlProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  api.session.current = adminSession;
  api.fetch.mockReset().mockResolvedValue(off);
  api.start.mockReset().mockResolvedValue({ enabled: true, message: "work", expires_in_seconds: 5_400 });
  api.end.mockReset().mockResolvedValue(off);
});
afterEach(cleanup);

describe("maintenance admin page", () => {
  it("keeps non-administrators out and never reads the state", () => {
    api.session.current = { session: {}, user: { role: "admin", twoFactorEnabled: false } };
    mount();
    expect(screen.getByRole("alert").textContent).toMatch(/Administrators only/);
    expect(api.fetch).not.toHaveBeenCalled();
  });
  it("shows normal operation and starts maintenance only after a second click, with a preset end time", async () => {
    mount();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Operating normally"));
    fireEvent.change(screen.getByLabelText(/Notice text/), { target: { value: "  DB work  " } });
    fireEvent.click(screen.getByLabelText("1 hour"));
    fireEvent.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect(api.start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm start" }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    const body = api.start.mock.calls[0][0] as { message: string; until: string };
    expect(body.message).toBe("DB work");
    expect(new Date(body.until).getTime() - Date.now()).toBeGreaterThan(59 * 60_000);
    expect(new Date(body.until).getTime() - Date.now()).toBeLessThan(61 * 60_000);
    expect(await screen.findByText("Maintenance started")).toBeTruthy();
    expect(screen.getByRole("button", { name: "End maintenance" })).toBeTruthy();
  });
  it("offers no end time in the past or beyond a day", async () => {
    mount();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Operating normally"));
    fireEvent.click(screen.getByLabelText("Custom"));
    fireEvent.change(screen.getByLabelText(/Expected end/), { target: { value: "2020-01-01T00:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect((await screen.findByRole("alert")).textContent).toContain("future");
    fireEvent.change(screen.getByLabelText(/Expected end/), { target: { value: "2099-01-01T00:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect((await screen.findByRole("alert")).textContent).toContain("24 hours");
    expect(api.start).not.toHaveBeenCalled();
  });
  it("while on: shows the countdown and facts, extends from the current end time, and ends with one click", async () => {
    const until = new Date(Date.now() + 20 * 60_000).toISOString();
    api.fetch.mockResolvedValue({ enabled: true, message: "work", until, set_at: "2026-11-07T09:00:00Z", expires_in_seconds: 2_000 });
    api.start.mockResolvedValue({ enabled: true, message: "work", until, expires_in_seconds: 2_000 });
    mount();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("In maintenance"));
    expect(screen.getByText("Until the planned end")).toBeTruthy();
    expect(screen.getByText("18:00 KST")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+30 min" }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    const sent = api.start.mock.calls[0][0] as { message: string; until: string };
    expect(sent.message).toBe("work");
    expect(new Date(sent.until).getTime() - new Date(until).getTime()).toBe(30 * 60_000);
    fireEvent.click(screen.getByRole("button", { name: "End maintenance" }));
    await waitFor(() => expect(api.end).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Maintenance ended")).toBeTruthy();
  });
  it("refuses an extension past 24 hours from now", async () => {
    const until = new Date(Date.now() + 23.8 * 3_600_000).toISOString();
    api.fetch.mockResolvedValue({ enabled: true, message: "", until, expires_in_seconds: 60_000 });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "+1 hour" }));
    expect((await screen.findByRole("alert")).textContent).toContain("24 hours");
    expect(api.start).not.toHaveBeenCalled();
  });
});
