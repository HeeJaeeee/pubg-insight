import { describe, expect, it } from "vitest";

import { resolveTheme } from "@/v2/foundation/theme";

describe("resolveTheme", () => {
  it("explicit choices win; system follows the OS", () => {
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
  });
});
