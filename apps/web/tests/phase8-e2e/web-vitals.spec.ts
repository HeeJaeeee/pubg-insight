import { expect, test } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { cleanPhase8Fixture, installApiProxy, seedPhase8Fixture } from "./support";

declare global {
  interface Window {
    __webVitals: {
      fcp: number;
      lcp: number;
      cls: number;
    };
  }
}

const BUDGETS = {
  ttfb: 500, // ms
  fcp: 1500, // ms
  lcp: 2500, // ms
  cls: 0.05,
  sharedJsGzipBytes: 250 * 1024, // 250 kB
};

test.describe("Phase 8 Web Vitals Lab Performance Measurement & Budgets", () => {
  test.beforeAll(() => seedPhase8Fixture());
  test.afterAll(() => cleanPhase8Fixture());

  test.beforeEach(async ({ page }) => {
    await installApiProxy(page);

    await page.addInitScript(() => {
      window.__webVitals = {
        fcp: 0,
        lcp: 0,
        cls: 0,
      };

      try {
        const fcpObserver = new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            if (entry.name === "first-contentful-paint") {
              window.__webVitals.fcp = entry.startTime;
            }
          }
        });
        fcpObserver.observe({ type: "paint", buffered: true });
      } catch {}

      try {
        const lcpObserver = new PerformanceObserver((entryList) => {
          const entries = entryList.getEntries();
          if (entries.length > 0) {
            window.__webVitals.lcp = entries[entries.length - 1].startTime;
          }
        });
        lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
      } catch {}

      try {
        const clsObserver = new PerformanceObserver((entryList) => {
          for (const entry of entryList.getEntries()) {
            const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
            if (!shift.hadRecentInput && typeof shift.value === "number") {
              window.__webVitals.cls += shift.value;
            }
          }
        });
        clsObserver.observe({ type: "layout-shift", buffered: true });
      } catch {}
    });
  });

  test("Shared bundle first-load JS satisfies <= 250 kB budget", () => {
    const webRoot = join(__dirname, "../..");
    const manifestPath = join(webRoot, ".next", "build-manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const files = new Set<string>([
      ...(manifest.rootMainFiles || []),
      ...(manifest.polyfillFiles || []),
    ]);

    let totalRawBytes = 0;
    let totalGzipBytes = 0;

    for (const relativeFile of files) {
      const fullPath = join(webRoot, ".next", relativeFile);
      const content = readFileSync(fullPath);
      totalRawBytes += content.length;
      totalGzipBytes += gzipSync(content).length;
    }

    console.log(
      `[Shared JS] Raw: ${(totalRawBytes / 1024).toFixed(1)} kB, Gzipped: ${(totalGzipBytes / 1024).toFixed(1)} kB (Budget: 250 kB)`
    );

    expect(totalGzipBytes).toBeLessThanOrEqual(BUDGETS.sharedJsGzipBytes);
  });

  const routes = [
    { name: "Search / Landing", path: "/" },
    { name: "Login", path: "/login" },
    { name: "Account", path: "/account" },
    { name: "Primary Vertical Slice", path: "/players/steam/WiskyNINJA" },
    { name: "Dense Statistics", path: "/players/steam/WiskyNINJA/statistics" },
  ];

  for (const route of routes) {
    test(`Web Vitals budget on ${route.name} (${route.path})`, async ({ page }) => {
      await page.goto(route.path, { waitUntil: "networkidle" });
      await page.waitForTimeout(500); // Allow LCP and initial shift stabilization

      const metrics = await page.evaluate(() => {
        const navEntries = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
        const ttfb = navEntries.length > 0 ? navEntries[0].responseStart - navEntries[0].requestStart : 0;
        return {
          ttfb,
          fcp: window.__webVitals.fcp,
          lcp: window.__webVitals.lcp || window.__webVitals.fcp,
          cls: window.__webVitals.cls,
        };
      });

      console.log(
        `[${route.name}] TTFB: ${metrics.ttfb.toFixed(1)}ms (<= ${BUDGETS.ttfb}ms), ` +
        `FCP: ${metrics.fcp.toFixed(1)}ms (<= ${BUDGETS.fcp}ms), ` +
        `LCP: ${metrics.lcp.toFixed(1)}ms (<= ${BUDGETS.lcp}ms), ` +
        `CLS: ${metrics.cls.toFixed(4)} (<= ${BUDGETS.cls})`
      );

      expect(metrics.ttfb, `TTFB on ${route.path} exceeded budget`).toBeLessThanOrEqual(BUDGETS.ttfb);
      expect(metrics.fcp, `FCP on ${route.path} exceeded budget`).toBeLessThanOrEqual(BUDGETS.fcp);
      expect(metrics.lcp, `LCP on ${route.path} exceeded budget`).toBeLessThanOrEqual(BUDGETS.lcp);
      expect(metrics.cls, `CLS on ${route.path} exceeded budget`).toBeLessThanOrEqual(BUDGETS.cls);
    });
  }
});
