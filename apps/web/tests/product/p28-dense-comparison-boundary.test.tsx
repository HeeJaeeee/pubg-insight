/**
 * P28-01 boundary RED: saved-comparison reopen/apply (P28-R03 -> ACC-18).
 *
 * The comparison selection model (toggle/select/guards) exists in
 * `@/api/statistics`, and owner-scoped persistence exists in
 * `@/api/comparison`, but no boundary restores a saved recipe back into the
 * live comparison selection, and no boundary resolves stale/missing recipe
 * operands truthfully. These tests FAIL until P28-04 implements the restore
 * mechanics without fabricating replacement operands.
 */
import { describe, expect, it } from "vitest";

describe("P28 saved-comparison restore boundary (RED)", () => {
  it("exposes a restore helper that rebuilds the live selection from a saved recipe", async () => {
    const mod = (await import(
      "@/api/statistics"
    )) as unknown as Record<string, unknown>;
    expect(typeof mod.applySavedComparisonToSelection).toBe("function");
  });

  it("exposes a stale-operand resolver that never fabricates replacements", async () => {
    const mod = (await import(
      "@/api/statistics"
    )) as unknown as Record<string, unknown>;
    expect(typeof mod.resolveSavedComparisonOperands).toBe("function");
  });
});
