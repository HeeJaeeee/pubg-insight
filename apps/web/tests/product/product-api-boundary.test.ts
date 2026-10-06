import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Product API Boundary Static Invariants", () => {
  const webSrcDir = path.resolve(__dirname, "../../src");

  function getSourceFiles(dir: string): string[] {
    if (!fs.existsSync(dir)) return [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...getSourceFiles(fullPath));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
    return files;
  }

  it("forbids raw fetch('/api/v1' in frontend source code outside of api boundary", () => {
    const allFiles = getSourceFiles(webSrcDir);
    const violatingFiles: string[] = [];

    for (const filePath of allFiles) {
      const relative = path.relative(webSrcDir, filePath);
      // Skip api boundary directory itself and auth internals
      if (relative.startsWith("api") || relative.startsWith("auth")) {
        continue;
      }
      const content = fs.readFileSync(filePath, "utf-8");
      if (/fetch\s*\(\s*["'`]\/api\/v1/.test(content)) {
        violatingFiles.push(relative);
      }
    }

    expect(violatingFiles).toEqual([]);
  });

  it("forbids hand-written duplicate product response interfaces in frontend components", () => {
    const allFiles = getSourceFiles(webSrcDir);
    const violatingFiles: string[] = [];
    const forbiddenPatterns = [
      /interface\s+PlayerSummaryResponse\b/,
      /type\s+PlayerSummaryResponse\s*=/,
      /interface\s+RecentMatchesResponse\b/,
      /type\s+RecentMatchesResponse\s*=/,
      /interface\s+MatchDetailResponse\b/,
      /type\s+MatchDetailResponse\s*=/,
      /interface\s+WeaponAnalyticsCollection\b/,
      /type\s+WeaponAnalyticsCollection\s*=/,
      /interface\s+AttachmentAnalyticsCollection\b/,
      /type\s+AttachmentAnalyticsCollection\s*=/,
    ];

    for (const filePath of allFiles) {
      const relative = path.relative(webSrcDir, filePath);
      if (relative.startsWith("api") || relative.startsWith("types")) {
        continue;
      }
      const content = fs.readFileSync(filePath, "utf-8");
      for (const pattern of forbiddenPatterns) {
        if (pattern.test(content)) {
          violatingFiles.push(`${relative} (${pattern.source})`);
        }
      }
    }

    expect(violatingFiles).toEqual([]);
  });

  it("requires apps/web/src/api/product.ts to exist and export query functions", async () => {
    const productModulePath = path.resolve(webSrcDir, "api/product.ts");
    expect(fs.existsSync(productModulePath)).toBe(true);

    const mod = await import("@/api/product");
    expect(typeof mod.playerQueryOptions).toBe("function");
    expect(typeof mod.recentMatchesQueryOptions).toBe("function");
    expect(typeof mod.matchDetailQueryOptions).toBe("function");
    expect(typeof mod.weaponAnalyticsQueryOptions).toBe("function");
    expect(typeof mod.attachmentAnalyticsQueryOptions).toBe("function");
    expect(typeof mod.seasonSummaryQueryOptions).toBe("function");
    expect(typeof mod.rankedSummaryQueryOptions).toBe("function");
    expect(typeof mod.lifetimeSummaryQueryOptions).toBe("function");
  });

  it("requires UIProvider or layout to provide TanStack QueryClientProvider", () => {
    const providersPath = path.resolve(webSrcDir, "ui/providers.tsx");
    const content = fs.readFileSync(providersPath, "utf-8");
    expect(content).toContain("QueryClientProvider");
    expect(content).toContain("@tanstack/react-query");
  });
});
