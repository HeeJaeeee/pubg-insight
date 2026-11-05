# Phase 18 — Anti-Slop / Image-led Interaction Corrective Rearchitecture

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Date:** 2026-09-24 KST  
**State:** active  
**Goal:** replace the shipped generic SaaS/AI-default visual composition with a PUBG-specific, object-first, image-led analytical interface while preserving accepted data/auth/cache semantics.

## Research basis

P18 is issued only after:

- direct forensic review of the live P17 Home and Player screenshots at 1920×1032;
- recovery of the Phase 2/5/8/16 product, motion, accessibility and visual contracts;
- fresh 2026-09-24 public-web review of AI-generated UI sameness, 2026 web-design direction, motion/accessibility guidance, and current PUBG UI/stat presentation;
- source/test audit showing why P16 could pass while visual hierarchy remained wrong.

Durable research evidence:

- `.agent/evidence/2026-09-24-phase18-anti-slop-image-motion-request.md`

The binding conclusion is **object-first analytical interface**: real PUBG subject imagery and interactive state carry the hierarchy; copy explains only what the product object cannot.

## P18-00 — Research, live-forensic audit and corrective contract freeze

**State: done**

- Analyze the supplied production screenshots and current source structure.
- Identify current AI-default patterns and distinguish them from valid existing tokens.
- Recover the binding historical design constraints.
- Review current 2026 external evidence rather than relying on old “modern UI” assumptions.
- Audit P16 acceptance tests and prove the perceptual blind spot:
  - DOM/text presence was tested;
  - rich image existence was tested;
  - browser acceptance scrolled the weapon region into view only to assert it, then returned to the top for screenshots;
  - no bounding-box/occupancy gate prevented narrow-document composition, oversized marketing hero, or dominant empty panels.
- Freeze the P18/P19 sequence.
- No production mutation.

## P18-01 — Anti-slop visual contract and RED perceptual gates

Create an executable product-specific visual contract before redesigning the implementation.

### Contract

Materialize a repository-owned anti-slop/design-direction contract covering:

- product hierarchy and above-fold priorities;
- allowed surface types and deliberate absence of generic card walls;
- typography roles and copy-density limits;
- Home search-first rule;
- Player summary information budget;
- weapon/attachment image dominance;
- object-continuity motion;
- prohibited generic/ambient motion;
- responsive geometry and target sizes;
- empty/loading/stale/partial states;
- reduced-motion equivalence;
- Dark/Light requirements.

### RED gates

Add failing tests against the current implementation for at least:

- Home has no three-equal marketing feature strip;
- player search is the dominant Home action above fold;
- Home shows a real official PUBG subject image above fold;
- primary interactive controls are >=44 CSS px;
- desktop layout is not a narrow centered document;
- unavailable rank does not reserve a dominant empty fixed rectangle;
- zero-match modes do not receive equal primary visual weight;
- primary Player viewport has a bounded information budget;
- selected rich weapon render is a dominant non-text object;
- no mixed English/Korean primary CTA copy;
- no blanket reveal/scroll-fade pattern.

Do not weaken existing P2/P5/P8/P16 contracts to make these tests pass.

## P18-02 — Home: Search / Object Canvas

Replace the current marketing landing composition.

### Remove

- giant “기본 전적은 빠르게. 무기 선택은 더 깊게.” marketing hero as the primary object;
- three equal Overview / Weapon / Attachment explanatory columns;
- explanatory copy that merely describes the product flow;
- decorative gradient/stripe treatments that do not encode state.

### Build

- search as the dominant first action;
- one large truthful official PUBG weapon/object visual as the principal visual counterweight;
- only minimal scope copy: player search, recent-32 telemetry, weapon/attachment context;
- compact Default Player / Favorites / Recent Search rows;
- deliberate asymmetric desktop composition that uses available canvas;
- mobile/tablet reflow that retains the task and object hierarchy rather than collapsing into generic stacked cards.

No autoplay carousel, parallax, floating glass panel, decorative looping motion, or generated PUBG imagery.

## P18-03 — Player Overview: TL;DR Competitive State

Rebuild the first player viewport for immediate comprehension.

Above-fold order:

1. player identity / platform / freshness;
2. meaningful current ranked/season state;
3. maximum 4–6 familiar core values;
4. one concise recent-form cue;
5. visible continuation toward Match / Weapon analysis.

Rules:

- prioritize active/non-zero mode;
- zero-match modes move to an explicit secondary disclosure;
- unavailable rank uses a compact state, never a large empty panel;
- no KPI card wall;
- no repeated raw-mode rows as the dominant layout;
- Season / Ranked / Lifetime remain baseline context;
- account actions use coherent Korean copy;
- primary controls meet >=44 CSS px target;
- pending/partial/stale remains truthful without blocking already available content.

## P18-04 — Player → Match → Weapon → Attachment Object Flow

Recompose the primary experience around the real differentiator.

- Keep recent match context human-readable: placement, mode/map/time where data exists; opaque match IDs secondary.
- Make the next analytical step spatially obvious rather than explained with marketing text.
- Move the first weapon insight close enough to the primary flow that it is not buried behind a wall of repeated season rows.
- Selected weapon:
  - rich official local PUBG render;
  - natural silhouette;
  - `object-fit: contain`;
  - image is the dominant non-text visual object;
  - only 3–4 high-value metrics visible at once.
- Weapon selector:
  - real weapon images + identity;
  - semantic selection remains accessible;
  - must not visually resemble native radio controls.
- Attachments:
  - slot/category relation visually belongs to the selected weapon;
  - real official attachment imagery where available;
  - avoid generic equal rectangular cards;
  - selected attachment exposes concise co-performance evidence;
  - unknown ID remains UNKNOWN.
- Preserve descriptive, non-causal metric language.

## P18-05 — Image-led Motion and Shared-object Continuity

Use time to reduce information density and preserve context.

### Required motion

- weapon thumbnail/selector → dominant render continuity;
- weapon A → B localized image transition with stable stage geometry;
- attachment selection → slot/detail image continuity;
- match/weapon context changes that preserve the user’s spatial anchor;
- localized numeric interpolation only for values that actually changed.

### Timing envelope

- feedback: ~120–180 ms;
- selection: ~160–220 ms;
- attachment/object continuity: ~180–260 ms;
- weapon/shared-object: ~240–320 ms;
- route/context: <=320 ms;
- ordinary spatial offset generally <=20 CSS px.

### Implementation policy

- keep the existing project-owned Motion boundary;
- native View Transition API may be used only as progressive enhancement when it materially improves object continuity;
- unsupported browsers receive the same functional final state;
- reduced motion collapses nonessential travel/animation to immediate final state.

### Forbidden

- blanket fade-up/reveal on scroll;
- hover lift/scale on every surface;
- ornamental bouncy springs;
- parallax or scroll-jacking;
- auto-playing hero motion;
- looping decorative animation;
- animated gradients/glows;
- fake progress;
- blocking transitions;
- motion as the sole information channel.

Capture deterministic before/action/end frames and motion-enabled/reduced-motion review artifacts.

## P18-06 — Dense Statistics and Shared Shell Harmonization

Dense Statistics remains deliberately secondary.

- preserve the explicit return path to Primary Experience;
- remove duplicate primary summary information;
- keep tables, comparison, methodology, sample/valid/partial counts and provenance where they belong;
- reduce decorative surfaces and generic card nesting;
- maintain progressive loading/content-visibility behavior;
- do not turn dense analytical tables into ornamental motion scenes.

## P18-07 — Perceptual, Responsive, Accessibility and Performance Acceptance

The acceptance layer must verify **visual outcome**, not only component presence.

### Canonical matrix

- 390×844 × Dark/Light;
- 1024×768 × Dark/Light;
- 1440×900 × Dark/Light;
- 200% zoom/reflow;
- motion-enabled and forced reduced-motion review.

### Geometry/perceptual assertions

Capture and assert bounding boxes/viewport ratios for critical regions.

At 1440 desktop, require:

- search visible without scroll;
- primary search/input/action target >=44 CSS px;
- real official PUBG subject imagery visible above fold on Home;
- deliberate canvas use rather than the current narrow centered document pattern;
- no dominant empty rank rectangle;
- core Player state readable in first viewport;
- no equal-weight wall of zero modes;
- selected weapon render materially larger/more dominant than selector thumbnails and surrounding secondary surfaces.

Thresholds must be frozen from deliberate P18 target layouts before GREEN, not reverse-engineered from a finished screenshot merely to pass.

### Regression gates

Run:

- product/unit/contract/typecheck;
- Phase 5/6/7 feature regression;
- Phase 8 responsive/a11y/motion/Web Vitals;
- canonical visual;
- dedicated P18 geometry/perceptual suite;
- motion review capture;
- security gate;
- production Next.js build;
- `git diff --check`.

No golden update solely to silence a mismatch.

## P18-08 — Development-checkout Terminal Acceptance

- Re-read the frozen P18 anti-slop rubric.
- Review final screenshots manually against that rubric.
- Review motion videos/artifacts for object continuity and restraint.
- Confirm no backend/API/schema/parser/metric/dependency drift unless separately approved by fresh evidence.
- Confirm all previous core functionality remains.
- Record accepted P18 source state and evidence.
- Mark P18 DONE.
- Set current task to P19 only when P18 is accepted and production promotion is explicitly ready to begin.
- Require durable checkpoint / `CHECKPOINT_MATCH`.

**P18 performs no production deployment.**

---

# Phase 19 — P18 Immutable Production Promotion

P19 is reserved now because production release is a separate safety boundary, but its exact candidate SHA/image IDs are intentionally not invented before P18 acceptance.

## P19-00 — Release issuance / accepted-source inventory

- consume the accepted P18 terminal evidence;
- review tracked/untracked state;
- freeze P17 as the known-good production rollback target;
- prove no unauthorized schema/API/metric/dependency drift.

## P19-01 — Immutable Git identity and artifacts

- create dedicated accepted P18 release commit;
- build exact ARM64 Web/Backend images;
- build same-source native validation images only if required by existing release gates;
- bind image/source identity and security evidence.

## P19-02 — Local release matrix

- run contract/product/core/dense/P18 perceptual/motion/hardening/security gates;
- Local Parity/capacity/release checks;
- no visual-golden weakening.

## P19-03 — Production safety boundary

- read-only production identity/volume/Alembic/manifest inventory;
- fresh verified PostgreSQL backup;
- freeze activation and rollback commands;
- no DB downgrade/reset/restore-over-active.

## P19-04 — Production activation

- recreate only Web/API/worker from exact P19 images;
- preserve PostgreSQL/Redis containers/volumes;
- verify health before public acceptance.

## P19-05 — Real-origin P18 visual/product acceptance

On `https://pubginsight.com`:

- health/readiness/JWKS/auth boundaries;
- search and Player flows;
- real official above-fold imagery;
- Home/Player anti-slop geometry assertions;
- Dark/Light responsive captures;
- real image-led weapon/attachment transitions;
- reduced-motion end-state equivalence;
- performance/cache behavior.

Do not accept a route merely because required DOM nodes exist.

## P19-06 — P19 → P17 → P19 rollback/forward proof

- Web/API/worker only;
- preserve DB/cache volumes and authoritative state;
- repeat real-origin smoke/perceptual acceptance after restoration;
- machine-readable rollback proof.

## P19-07 — Terminal acceptance

- reconcile ROADMAP/ENVIRONMENT/RELEASE_RUNBOOK/handoff;
- record final production identities;
- terminal contract/security/ops checks;
- workplan terminal unless a later task is explicitly issued;
- require `CHECKPOINT_MATCH`.

## P20 boundary

P20 is **not issued**. New product scope, data semantics, or further UX work requires fresh evidence after P19. Do not invent a continuation simply to keep phase numbers moving.

## Hard boundaries for P18/P19

- no backend/API/schema/parser/metric change by default;
- no dependency upgrade by default;
- no generated PUBG weapon/attachment imagery;
- no competitor visual cloning;
- no reset/revert/clean/stash-all;
- no test weakening;
- no visual-golden rewrite to hide failure;
- no secrets/PII in evidence;
- production remains P17 until P19 passes its production acceptance.
