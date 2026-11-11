// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";

import { trafficQueryKeys, type TrafficSummary } from "@/api/traffic";
import en from "@/messages/en.json";
import { NextIntlProvider } from "@/ui/providers/NextIntlProvider";
import { TrafficPanel } from "@/v2/scenes/admin/TrafficPanel";

afterEach(cleanup);

const win = {
  covered_since: 1_790_000_000,
  visitors_since: 1_790_000_000,
  requests: 1000,
  visitors: 120,
  bytes: 5_242_880,
  status: { "2xx": 940, "3xx": 0, "4xx": 50, "5xx": 10 },
  bots: 200,
  humans: 800,
  top_paths: [{ path: "/players/steam/:id", count: 400 }],
  top_referrers: [{ host: "www.google.com", count: 30 }],
};

function renderWith(data: TrafficSummary) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  queryClient.setQueryData<TrafficSummary>(trafficQueryKeys.all, data);
  const view = render(
    <NextIntlProvider locale="en" messages={en}>
      <QueryClientProvider client={queryClient}>
        <TrafficPanel />
      </QueryClientProvider>
    </NextIntlProvider>,
  );
  return { ...view, queryClient };
}

describe("TrafficPanel states", () => {
  it("shows the figures, top lists and no Korean in English", () => {
    const { container, queryClient } = renderWith({ available: true, stale: false, generated_at: 1_790_000_100, windows: { "24h": win, "7d": win } });
    const text = container.textContent ?? "";
    expect(text).toContain("Traffic");
    expect(text).toContain("1,000");
    expect(text).toContain("6%");
    expect(text).toContain("20%");
    expect(text).toContain("5 MB");
    expect(text).toContain("/players/steam/:id");
    expect(text).toContain("www.google.com");
    expect(text).toContain("Visitors (approx)");
    expect(text).toContain("Updated");
    expect(text).toContain("2xx 940");
    expect(text).toContain("5xx 10");
    expect(text).toContain("Humans 800");
    expect(text).toContain("Bots 200");
    expect(text).not.toMatch(/[가-힣]/);
    queryClient.clear();
  });

  it("warns when the summary is stale", () => {
    const { container, queryClient } = renderWith({ available: true, stale: true, generated_at: 1_790_000_100, windows: { "24h": win, "7d": win } });
    expect(container.textContent).toContain("The summary has not updated since");
    queryClient.clear();
  });

  it("warns about stale data even when generated_at is missing", () => {
    const { container, queryClient } = renderWith({ available: true, stale: true, windows: { "24h": win, "7d": win } });
    expect(container.textContent).toContain("The summary has not updated since");
    queryClient.clear();
  });

  it("says there is no data when the API reports none", () => {
    const { container, queryClient } = renderWith({ available: false, stale: false });
    expect(container.textContent).toContain("No traffic summary yet");
    queryClient.clear();
  });
});
