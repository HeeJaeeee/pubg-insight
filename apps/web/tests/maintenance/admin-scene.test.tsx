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
  it("asks for a second click before starting and sends the trimmed message", async () => {
    mount();
    fireEvent.change(await screen.findByLabelText("Notice text"), { target: { value: "  DB work  " } });
    fireEvent.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect(api.start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm start" }));
    await waitFor(() => expect(api.start).toHaveBeenCalledWith({ message: "DB work", until: null }));
    expect(await screen.findByText("Maintenance started")).toBeTruthy();
    expect(screen.getByRole("button", { name: "End maintenance" })).toBeTruthy();
    expect(document.body.textContent).toContain("Ends automatically in 90 minutes");
  });
  it("rejects an end time in the past before calling the API", async () => {
    mount();
    fireEvent.change(await screen.findByLabelText("Expected end (KST)"), { target: { value: "2020-01-01T00:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect((await screen.findByRole("alert")).textContent).toContain("future");
    expect(api.start).not.toHaveBeenCalled();
  });
  it("ends maintenance with one click when it is on", async () => {
    api.fetch.mockResolvedValue({ enabled: true, message: "work", expires_in_seconds: 600 });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "End maintenance" }));
    await waitFor(() => expect(api.end).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Maintenance ended")).toBeTruthy();
  });
});
