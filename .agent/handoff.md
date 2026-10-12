# SEO indexing fix (seo-indexing-fix)
Status: PARTIAL - code done locally, NOT deployed, NOT committed.
Done: robots.ts, sitemap.ts, src/seo.ts (canonical/hreflang Link header + X-Robots-Tag noindex via proxy), alternateLinks:false, WebSite JSON-LD on home, metadata siteName. Player pages stay indexable (user choice); ?view=* and match pages noindex.
Unloadable test (env, SWC ACL, loads untouched next.config.ts): tests/product/asset-cache-policy.test.ts.`nGap: local `next build` blocked (SWC refuses profile ACL); verify via web-release docker build, then curl /robots.txt /sitemap.xml and Link/X-Robots-Tag on /players/... and /en/players/...
NEXT: ask user to approve commit+deploy; after deploy tell user to submit sitemap and press "수정 결과 확인" in Search Console.
Post-deploy probes (rollback criteria): /robots.txt and /sitemap.xml 200 non-HTML; / HTML has ld+json and og:site_name; https Link canonical on /, /en, /notices?id=x, /players/steam/<n>, /en/...; X-Robots-Tag noindex on /login?next=, players ?view=detail, matches; no http:// hreflang.

