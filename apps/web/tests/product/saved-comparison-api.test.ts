import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { accountQueryKeys } from "@/api/queryKeys";
import {
  comparisonsQueryOptions,
  createSavedComparison,
  deleteSavedComparison,
  getSavedComparisons,
  renameSavedComparison,
} from "@/api/comparison";

describe("Phase 7 saved-comparison frontend API boundary", () => {
  it("exposes a stable account-scoped query key", () => {
    expect(accountQueryKeys.comparisons()).toEqual(["account", "comparisons"]);
  });

  it("exports generated-contract protected API helpers", () => {
    expect(typeof getSavedComparisons).toBe("function");
    expect(typeof createSavedComparison).toBe("function");
    expect(typeof renameSavedComparison).toBe("function");
    expect(typeof deleteSavedComparison).toBe("function");
    expect(typeof comparisonsQueryOptions).toBe("function");
  });

  it("uses generated schema types and the existing service-token boundary", () => {
    const sourcePath = path.resolve(__dirname, "../../src/api/comparison.ts");
    const source = fs.readFileSync(sourcePath, "utf-8");

    expect(source).toContain("contracts/generated/api.d.ts");
    expect(source).toContain("withServiceToken");
    expect(source).not.toMatch(/interface\s+SavedComparison(Item|sResponse|Request)/);
    expect(source).not.toMatch(/localStorage|sessionStorage/);
    expect(source).not.toMatch(/auth_subject/);
  });
});
