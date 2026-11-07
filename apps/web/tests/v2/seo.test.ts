import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import proxy, { config } from "@/proxy";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import * as seo from "@/seo";
import { readFileSync } from "node:fs";
import { LOBBY_MAPS, mapSlug } from "@/v2/assets/registry";
import { LEADERBOARD_REGIONS } from "@/v2/scenes/leaderboard/LeaderboardScene";
import { metadata as labMetadata } from "@/app/[locale]/lab/layout";
vi.mock("@/v2/foundation/V2Root", () => ({ V2Root: () => null }));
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
  it("keeps public player, detail-statistics and match pages indexable", () => {
    expect(seoHeaders("/players/steam/Foo", q("weapon=x")).robots).toBeUndefined();
    expect(seoHeaders("/players/steam/Foo", q("weapon=x")).link).toContain('<https://pubginsight.com/players/steam/Foo>; rel="canonical"');
    for (const p of ["/players/steam/Foo", "/en/players/kakao/Bar", "/players/steam/Foo/matches/m1"]) {
      for (const query of ["", "view=detail", "view=anything", "weapon=x"]) {
        expect(seoHeaders(p, q(query)).robots, `${p}?${query}`).toBeUndefined();
      }
    }
    expect(seoHeaders("/players/steam/Foo", q("view=detail")).link).toContain('<https://pubginsight.com/players/steam/Foo?view=detail>; rel="canonical"');
  });
  it("limits exclusions to individually named account, authentication and token utilities", () => {
    for (const p of ["/login", "/signup", "/reset-password", "/verified", "/welcome", "/account", "/admin/users", "/admin/notices", "/admin/patch-notes"]) {
      for (const locale of ["", "/en"]) {
        const path = `${locale}${p}`;
        const h = seoHeaders(path, q("next=/x&token=secret&error_description=private"));
        expect(h.robots, path).toBe("noindex");
        expect(h.link, path).toContain(`<https://pubginsight.com${path}>; rel="canonical"`);
        expect(h.link).not.toContain("secret");
      }
    }
    expect(labMetadata.robots).toEqual({ index: false, follow: false });
  });
  it("uses the same HTML and header canonical with normalized content-identity queries", () => {
    const cases = [
      ["/en/compare", "p=steam%3AFoo&p=steam%3Afoo&p=kakao%3ABar&p=invalid%3AIgnored&utm_source=x", "/en/compare?p=steam%3AFoo&p=kakao%3ABar"],
      ["/compare", "p=Bar&p=steam%3AFoo", "/compare?p=steam%3ABar&p=steam%3AFoo"],
      ["/players/steam/Foo", "view=detail&weapon=x&utm_source=x", "/players/steam/Foo?view=detail"],
      ["/players/steam/Foo", "view=anything", "/players/steam/Foo"],
      ["/players/steam/Foo/matches/m1", "view=detail&weapon=x", "/players/steam/Foo/matches/m1"],
      ["/leaderboards", "shard=pc-kakao&mode=solo&utm_source=x", "/leaderboards?shard=pc-kakao"],
      ["/leaderboards", "shard=invalid", "/leaderboards"],
      ["/en/maps/ERANGEL", "layer=deaths", "/en/maps/erangel"],
      ["/privacy", "token=secret", "/privacy"],
    ];
    for (const [path, query, expected] of cases) {
      const metadata = seo.canonicalMetadata(path!, q(query));
      const canonical = `https://pubginsight.com${expected}`;
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(seoHeaders(path!, q(query)).link).toContain(`<${canonical}>; rel="canonical"`);
      expect(metadata.alternates?.languages?.ko).toBe(canonical.replace("/en/", "/"));
      expect(metadata.alternates?.languages?.en).toBe(canonical.includes("/en/") ? canonical : canonical.replace(".com/", ".com/en/"));
    }
    for (const { shard } of LEADERBOARD_REGIONS.flatMap((g) => g.shards)) {
      expect(seoHeaders("/leaderboards", q(`shard=${shard}`)).link).toContain(`/leaderboards?shard=${shard}>`);
    }
    expect(seo.publicPageMetadata("/leaderboards", "en", q("shard=pc-na")).alternates?.canonical).toBe("https://pubginsight.com/en/leaderboards?shard=pc-na");
  });
  it("overwrites spoofed metadata request headers and forwards only semantic query values", async () => {
    const res = await proxy(new NextRequest("http://localhost:3100/en/players/steam/Foo?view=detail&token=secret&utm_source=x", {
      headers: { "x-pi-pathname": "/account", "x-pi-search": "token=spoofed", cookie: "session=keep" },
    }));
    expect(res.headers.get("x-middleware-request-x-pi-pathname")).toBe("/en/players/steam/Foo");
    expect(res.headers.get("x-middleware-request-x-pi-search")).toBe("view=detail");
    expect(res.headers.get("x-middleware-request-cookie")).toContain("session=keep");
    const utility = await proxy(new NextRequest("http://localhost:3100/reset-password?token=secret&next=/account"));
    expect(utility.headers.get("x-middleware-request-x-pi-search")).toBe("");
  });
  it("has localized route-specific fallback copy without changing share cards", () => {
    for (const path of ["/login", "/signup", "/reset-password", "/verified", "/welcome", "/account", "/admin/users", "/admin/notices", "/admin/patch-notes", "/terms", "/privacy", "/compare"]) {
      const ko = seo.fallbackPageMetadata(path);
      const en = seo.fallbackPageMetadata(`/en${path}`);
      expect(ko.title, path).not.toBe("PUBG Insight");
      expect(en.title).not.toBe(ko.title);
      expect(ko.description).toMatch(/[가-힣]/);
      expect(en.description).not.toMatch(/[가-힣]/);
      expect(ko.openGraph).toBeUndefined();
      expect(ko.twitter).toBeUndefined();
    }
  });
  it("does not mark the temporary Apache outage document noindex", () => {
    const fallback = readFileSync("../../infra/apache/fallback/busy.html", "utf8");
    expect(fallback).not.toMatch(/noindex/i);
  });
  it("adds the headers through the proxy and drops next-intl's http hreflang", async () => {
    const res = await proxy(new NextRequest("http://localhost:3100/en/leaderboards"));
    const link = res.headers.get("link") ?? "";
    expect(link).not.toContain("http://");
    expect(link).toContain('rel="canonical"');
    expect((await proxy(new NextRequest("http://localhost:3100/login?next=%2Fa"))).headers.get("x-robots-tag")).toBe("noindex");
  });
  it("serves robots.txt and a sitemap with hreflang alternates", () => {
    expect(robots().sitemap).toBe("https://pubginsight.com/sitemap.xml");
    const map = sitemap();
    expect(map.map((e) => e.url)).toContain("https://pubginsight.com/leaderboards");
    expect(map.map((e) => e.url)).toContain("https://pubginsight.com/en/leaderboards");
    expect(map[0]!.alternates?.languages).toEqual({ ko: "https://pubginsight.com/", en: "https://pubginsight.com/en" });
    for (const key of LOBBY_MAPS) {
      const slug = mapSlug(key);
      expect(map.map((e) => e.url)).toContain(`https://pubginsight.com/maps/${slug}`);
      expect(map.map((e) => e.url)).toContain(`https://pubginsight.com/en/maps/${slug}`);
    }
  });
});
