import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import proxy, { config } from "@/proxy";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import * as seo from "@/seo";
const { seoHeaders } = seo;

const q = (s = "") => new URLSearchParams(s);

describe("seo policy", () => {
  it("provides localized public page metadata and HTML canonical matching the header policy", () => {
    for (const path of ["/", "/leaderboards", "/weapons", "/notices", "/patch-notes"] as const) {
      const ko = seo.publicPageMetadata(path, "ko");
      const en = seo.publicPageMetadata(path, "en");
      expect(ko.title).not.toBe(en.title);
      expect(ko.description).toMatch(/[가-힣]/);
      expect(en.description).not.toMatch(/[가-힣]/);
      expect(ko.alternates?.canonical).toBe(seo.localizedUrl(path, "ko"));
      expect(en.alternates?.canonical).toBe(seo.localizedUrl(path, "en"));
      expect(en.alternates?.languages).toEqual({ ko: seo.localizedUrl(path, "ko"), en: seo.localizedUrl(path, "en"), "x-default": seo.localizedUrl(path, "ko") });
    }
  });
  it("localizes dotted page URLs while leaving assets and machine endpoints alone", () => {
    for (const url of ["/missing.html", "/en/missing.html", "/nested/page.html", "/players/steam/Player.Name"]) {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url }), url).toBe(true);
    }
    for (const url of ["/robots.txt", "/sitemap.xml", "/assets/file.png", "/fonts/font.woff2", "/demo/replay.json", "/og/icons/x.png", "/_next/static/a.js", "/api/auth/get-session", "/health/ready", "/favicon.ico", "/icon-192.png", "/manifest.webmanifest"]) {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url }), url).toBe(false);
    }
  });
  it("canonicalizes indexable pages to https without the query, with hreflang pairs", () => {
    const { link, robots: tag } = seoHeaders("/en/notices", q("id=abc"));
    expect(tag).toBeUndefined();
    expect(link).toContain('<https://pubginsight.com/en/notices>; rel="canonical"');
    expect(link).toContain('<https://pubginsight.com/notices>; rel="alternate"; hreflang="ko"');
    expect(link).toContain('<https://pubginsight.com/en/notices>; rel="alternate"; hreflang="en"');
    expect(seoHeaders("/", q()).link).toContain('<https://pubginsight.com/>; rel="canonical"');
    expect(seoHeaders("/en", q()).link).toContain('<https://pubginsight.com/en>; rel="canonical"');
  });
  it("keeps player pages indexable but ?view variants, auth/account and match pages out", () => {
    expect(seoHeaders("/players/steam/Foo", q("weapon=x")).robots).toBeUndefined();
    expect(seoHeaders("/players/steam/Foo", q("weapon=x")).link).toContain('<https://pubginsight.com/players/steam/Foo>; rel="canonical"');
    expect(seoHeaders("/players/steam/Foo", q("view=detail")).robots).toBe("noindex");
    for (const p of ["/login", "/en/signup", "/reset-password", "/account", "/admin/users", "/players/steam/Foo/matches/m1"]) {
      const h = seoHeaders(p, q("next=/x"));
      expect(h.robots, p).toBe("noindex");
      expect(h.link, p).toBeUndefined();
    }
  });
  it("adds the headers through the proxy and drops next-intl's http hreflang", () => {
    const res = proxy(new NextRequest("http://localhost:3100/en/leaderboards"));
    const link = res.headers.get("link") ?? "";
    expect(link).not.toContain("http://");
    expect(link).toContain('rel="canonical"');
    expect(proxy(new NextRequest("http://localhost:3100/login?next=%2Fa")).headers.get("x-robots-tag")).toBe("noindex");
  });
  it("serves robots.txt and a sitemap with hreflang alternates", () => {
    expect(robots().sitemap).toBe("https://pubginsight.com/sitemap.xml");
    const map = sitemap();
    expect(map.map((e) => e.url)).toContain("https://pubginsight.com/leaderboards");
    expect(map.map((e) => e.url)).toContain("https://pubginsight.com/en/leaderboards");
    expect(map[0]!.alternates?.languages).toEqual({ ko: "https://pubginsight.com/", en: "https://pubginsight.com/en" });
  });
});
