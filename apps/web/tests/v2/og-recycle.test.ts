import { describe, expect, it } from "vitest";

import { RECYCLE_RSS_BYTES, shouldRecycle } from "@/og/render";

describe("web memory guard for card rendering", () => {
  it("recycles the server only above one GiB resident, which is below the 1.5 GiB container limit", () => {
    expect(RECYCLE_RSS_BYTES).toBe(1024 ** 3);
    expect(shouldRecycle(900 * 1024 ** 2)).toBe(false);
    expect(shouldRecycle(1024 ** 3)).toBe(false);
    expect(shouldRecycle(1024 ** 3 + 1)).toBe(true);
    expect(shouldRecycle(5, 4)).toBe(true);
  });
});

import robots from "@/app/robots";

describe("robots.txt crawler policy", () => {
  it("keeps account pages and the API away from AI crawlers with a delay, and leaves search engines on the plain rule", () => {
    const rules = robots().rules as Array<{ userAgent: string | string[]; disallow?: string | string[]; crawlDelay?: number }>;
    const ai = rules.find((rule) => Array.isArray(rule.userAgent) && rule.userAgent.includes("ClaudeBot"))!;
    expect(ai.crawlDelay).toBe(10);
    for (const path of ["/api/", "/login", "/en/login", "/signup", "/en/signup", "/reset-password", "/account", "/admin"]) expect(ai.disallow).toContain(path);
    expect(ai.userAgent).toEqual(expect.arrayContaining(["GPTBot", "CCBot", "anthropic-ai"]));
    const general = rules.find((rule) => rule.userAgent === "*")!;
    expect(general.disallow).toEqual(["/api/"]);
    expect(general.crawlDelay).toBeUndefined();
  });
});
