# ADR 0009 — Human-verified PUBG acquisition

Accepted direction: user 2026-11-06 selected guest access plus human verification.

Public HTML, metadata and link previews may read stored data but cannot call PUBG or enqueue ingestion/refresh. FastAPI enforces this for every HTTP ProductService instance, including direct API requests; User-Agent is not an authorization signal. Trusted worker services retain their existing bounded acquisition policy.

When acquisition is needed, return HTTP 428 HUMAN_VERIFICATION_REQUIRED (never a fabricated not-found). The browser displays the existing Turnstile widget. A same-origin Next.js endpoint verifies the one-use token, expected action and hostname, then writes a random opaque, 10-minute, IP-and-resource-bound grant under abuse:pubg:grant:. The browser holds the grant in memory and forwards it in X-PUBG-Grant. FastAPI checks Redis before allowing acquisition. Grants confer no account identity. Missing/expired/mismatched grants never trigger upstream calls; Redis failure never permits acquisition. Existing per-IP admission, shared key budget, single-flight, cooldown and bounded retry remain in force.

Stored pending/stale responses remain readable without acquisition; the browser requests a grant to advance pending work, then retries exactly once. SSR does not run this browser challenge. A newer grant from a parallel request is reused. Expiry, cancellation and page navigation settle the waiting request and remove its dialog entry; a late response cannot finish a different resource's check. Unknown player discovery denied with428 cannot establish that its match is absent, so that match's SSR shell also remains200 until discovery can confirm absence.

Options considered: login-only acquisition (rejected by user); User-Agent blocking alone (spoofable and does not cover HTML fan-out); server-enforced read-only access plus scoped human grants (selected). A human challenge reduces automated acquisition but cannot guarantee that a malicious human or challenge-solving service never obtains a grant.

OOM mitigation preserves frozen metrics: player analytics select only that player's weapon uses, outgoing damage/kills, attachment transitions and placement. Full match-detail reads remain unchanged. No arbitrary event truncation or memory-limit increase.

Live evidence at 12:22 KST: GPTBot 2,799 origin requests since11:20, peak98/min, most player pages. API cgroup OOM at11:08:20 and11:46:49, with Apache upstream timeout/reset at11:46. Edge520/521 not fully attributed. Candidate changes are not production acceptance.

Temporary operational containment: Apache denies GPTBot/l9scan on player/compare and product/OG API routes before proxying. This limits identified crawlers only and must not be mistaken for the final human-grant boundary. The existing configuration is backed up on the host. Remove this temporary rule after the application boundary is deployed and independently accepted.

## Continuation update — dedicated automatic verification and isolated acceptance

Created a dedicated Non-interactive Turnstile widget for pubginsight.com, without pre-clearance. Acquisition uses NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY and PUBG_ACQUISITION_TURNSTILE_SECRET_KEY; existing login keys remain independent. Secret stored root-only and production.env backed up before merge. Images have not yet been activated.

The user manually started the preview after automatic launch was rejected. Actual Edge browser1440/390 automatic fixture flow passed: SSR200, one grant,6 proof retries each, zero runtime errors/overflow. This is not a live Turnstile token acceptance claim. Dedicated-key regressions, canonical UI and optimized build passed.

Fresh ops/projectctl220PASS. Corrected obsolete384m test expectation to the approved1024m baseline; both384m and1536m negative controls still fail. Account-route principal overrides now restore between tests (combined41PASS).

Full Parity on the shared OCI host must use a separate COMPOSE_PROJECT_NAME, network and both named volumes; no production volumes/environment are mounted. Compose namespace overrides retain production defaults. verify-parity --network checks exact expected network membership; wrong-network negative control fails. Remaining: isolated fullParity/ordinaryRQ and release gates, then authorized canonical deployment.

## Amendment 2026-11-06 — pre-solved token

Live measurement (Chrome, new nicknames): Turnstile solve 2.3-4.9s, `/api/pubg/verify` ~70ms, grant retry 0.3-0.7s, origin 428 ~0.5s. Cloudflare proxy and Apache `RemoteIPHeader CF-Connecting-IP` were checked and are not causes. To hide the solve time, focusing a `form[data-pubg-search]` field mounts a hidden widget (same site key, action `pubg-acquire`). Its token is held in memory (max 240s, single use) and posted to `/api/pubg/verify` with the scope of the first 428 check; the server still binds scope and IP, so grants are unchanged. A rejected pre-solved token falls back to the visible dialog.

## Amendment 2026-11-07 — quiet-first dialog

The first release showed the check dialog for the whole solve and stretched it to the viewport (the page-root `.v2-root` rule `min-height: 100dvh; position: relative` overrode the dialog). Now the dialog is a small fixed card and the check is quiet-first: a non-modal, invisible dialog hosts the widget; it becomes visible only when Turnstile asks for interaction (`before-interactive-callback`), reports an error/expiry, verify is rejected, or the solve exceeds 10s. Pointing at a player link, like focusing the search field, also arms the pre-solved token.
