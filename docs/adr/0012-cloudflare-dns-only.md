# ADR 0012 — Serve pubginsight.com DNS-only (grey cloud) from the Chuncheon origin

Status: accepted 2026-11-11 (owner request). Evidence: measurements in the 2026-11-10/11 slow-site investigation (session transcript; figures below).

## Context

Origin response is fast (0.13-0.2 s for `/`, 0.03 s median for 40 assets, 25 parallel chunks in 0.11 s). Through the Cloudflare proxy the same requests took a median 0.7-1.2 s per asset (max 2.8-4.3 s, browser TTFB 7-9 s for 14 KB chunks, home load 11 s). Korean ISPs reach LAX/HKG/NRT instead of ICN (Globalping: KT 3/3 LAX, SK Broadband HKG); the colo changes over time and cannot be set on the free plan. HTTP/3 and ECH are off (owner: earlier protocol errors). Paid Argo and HTML caching were rejected by the owner.

## Decision

Switch the `pubginsight.com` and `www` DNS records to DNS-only. Apache (prefork, Let's Encrypt certificate for both names, shared with other vhosts) terminates TLS and proxies to the web/API containers as before.

Analytics replacing the proxy-based Cloudflare Traffic tab:

* Cloudflare Web Analytics beacon (manual snippet, host-gated to `pubginsight.com` in `apps/web/src/app/[locale]/layout.tsx`; CSP allows `static.cloudflareinsights.com` and `cloudflareinsights.com`). Page views, visits, referrers, countries, Web Vitals.
* Request-level traffic from the Apache access log: `infra/ops/pubg-traffic-report.sh` (GoAccess). Requests, status codes, bandwidth, top paths, bots, now with real client IPs.
* Not replaced: Cloudflare WAF/DDoS and security-event analytics.
* Admin panel of the same numbers (host timer, Redis, API, web): `docs/superpowers/specs/2026-11-11-admin-traffic-summary-design.md`.

## Consequences

* Origin IP becomes public; abuse control relies on the app's 428 acquisition gate and per-IP limits. Apache now sees the real client in `REMOTE_ADDR`, so `X-Real-IP` (the only client header the app trusts; `X-Forwarded-For` and `CF-Connecting-IP` are ignored and tested) carries real IPs instead of Cloudflare edge IPs.
* Browsers connect directly to prefork Apache over HTTP/1.1 (no `mod_http2`; `mod_php` is loaded for other vhosts, so event MPM needs those moved to php-fpm). A 15-browser burst showed p95 1.9 s from process fork ramp-up, no `MaxRequestWorkers` events. Planned follow-ups, each separately approved: raise prefork spare servers; migrate to event MPM + php-fpm last.
* Overseas visitors lose the edge network.
* Rollback: set the DNS records back to proxied.
