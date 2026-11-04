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

import { readPref } from "@/v2/foundation/theme";
describe("default theme", () => {
  it("unset storage means dark (brand default); system is an explicit choice", () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null };
    expect(readPref()).toBe("dark");
    store.set("v2-theme", "system");
    expect(readPref()).toBe("system");
    store.set("v2-theme", "light");
    expect(readPref()).toBe("light");
  });
});
