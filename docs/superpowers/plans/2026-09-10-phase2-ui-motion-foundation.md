# Phase 2 UI / Motion Foundation Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-quality, PUBG-specific UI/motion foundation with governed tokens, typography, Astryx wrappers, motion primitives, responsive composition, deterministic Storybook states, and the first canonical visual golden without implementing later-phase product flows.

**Architecture:** Phase 2 creates reusable production primitives and PUBG-object compositions under `apps/web/src/ui/` and motion infrastructure under `apps/web/src/motion/`. Feature/application code may consume these boundaries later, but direct Astryx imports remain confined to `ui/` and direct Motion imports to `motion/`. Storybook and visual QA prove the foundation independently from Phase 3 auth and Phase 4/5 data/product-flow implementation.

**Tech Stack:** Next.js 16.3.4, React 19.2.0, TypeScript 5.9.3, Astryx 0.5.2, StyleX 0.19.0, Motion 13.2.0, Storybook 10.5.10, Playwright 1.63.0, Vitest 4.1.11.

**Spec:** `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md` Phase 2 plus `docs/design/UI_UX_SYSTEM.md`, `MOTION_SYSTEM.md`, `RESPONSIVE_RULES.md`, `STATE_MATRIX.md`, `ANTI_GENERIC_RULES.md`, `VISUAL_REFERENCES.md`, `UX_COPY.md`, `docs/quality/VISUAL_QA.md`, and `ACCESSIBILITY_QA.md`.

## Global Constraints

- Do not change dependency versions or lockfiles.
- Do not implement Phase 3 auth, Phase 4 PUBG ingestion, Phase 5 production vertical-slice data flow, or backend contracts.
- No generic KPI-card dashboard, placeholder dashboard, decorative gradients/blobs/random lines, default hover-lift, blanket fade-up, arbitrary scale(1.02), or marketing filler copy.
- Every color/radius/shadow/spacing/typography value used by production UI must come from the governed token layer. Palette decisions must be justified by official PUBG/reference evidence or neutral semantic requirements; do not invent an arbitrary “AI-looking” palette.
- Official PUBG imagery only when subject imagery is needed. Preserve original silhouette/aspect ratio and record local asset provenance. Do not hotlink runtime assets.
- Direct Astryx imports are allowed only under `apps/web/src/ui/`.
- Direct Motion imports are allowed only under `apps/web/src/motion/`.
- Dark and Light are separate designed themes, not mechanical inversion.
- Canonical visual matrix: 390, 1024, 1440 × dark/light.
- Reduced-motion mode must preserve hierarchy, information, and interaction outcomes.
- A visual snapshot is not proof of interaction correctness; interaction/state behavior needs executable tests.
- Newly discovered meaningful implementation work must be added to `.agent/workplan.json` before implementation, then checkpointed after a verified durable boundary.

---

### Task 1: Phase 2 baseline and visual-language freeze

**Files:**
- Modify: `docs/design/UI_UX_SYSTEM.md`
- Modify: `docs/design/VISUAL_REFERENCES.md`
- Modify: `docs/design/ANTI_GENERIC_RULES.md`
- Modify: `docs/design/UX_COPY.md` only if a production foundation label/copy rule needs clarification
- Create: `apps/web/src/ui/tokens.css`
- Create: `apps/web/src/ui/typography.css`
- Create: `apps/web/src/ui/theme.ts`
- Test: `apps/web/tests/ui/tokens.test.ts`

**Interfaces:**
- Consumes: Phase 1 frozen architecture/API boundary and Phase 0/1 design contracts.
- Produces: semantic token names, typography scale, theme contract, visual-reference rationale consumed by all later Phase 2 tasks.

- [ ] **Step 1: Run fresh baseline before UI edits**

Run:
```text
python tools/projectctl.py context
python tools/projectctl.py verify-state
python tools/projectctl.py doctor
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
backend/.venv/Scripts/python.exe -m pytest -q backend/tests tests/test_projectctl.py
corepack pnpm --filter @pubg-insight/web typecheck
```
Expected: repository state reconciles, current P2 task/step is visible, and all inherited gates are GREEN before design implementation.

- [ ] **Step 2: Freeze evidence-based visual language**

Record in `UI_UX_SYSTEM.md` and `VISUAL_REFERENCES.md` the exact semantic roles to be implemented: canvas/surface/text/muted/divider/accent/positive/warning/danger/focus; spacing scale; radii; shadows; type hierarchy; and reference rationale. Do not choose a decorative palette. Each non-neutral accent must be tied to PUBG subject recognition/reference evidence or a clear semantic state.

- [ ] **Step 3: Write RED token-governance tests**

The test must fail until `tokens.css`, `typography.css`, and `theme.ts` exist and expose a stable semantic contract. It must reject production UI styles that hardcode arbitrary hex/rgb values outside the token files once UI files exist.

- [ ] **Step 4: Implement token and typography layers**

Create semantic CSS custom properties for Dark/Light, responsive spacing/layout tokens, focus treatment, typography roles, and restrained radius/shadow scales. The token names describe role, not color names. Typography must remain deterministic without introducing a new font dependency; locally curated fonts are permitted only with license/provenance evidence already available to the repository.

- [ ] **Step 5: Verify Task 1**

Run token tests, frontend typecheck, `git diff --check`, update ledger/evidence, then create a durable checkpoint.

---

### Task 2: Astryx boundary and accessible production primitives

**Files:**
- Create: `apps/web/src/ui/index.ts`
- Create: `apps/web/src/ui/providers.tsx`
- Create: `apps/web/src/ui/primitives/Action.tsx`
- Create: `apps/web/src/ui/primitives/Field.tsx`
- Create: `apps/web/src/ui/primitives/Surface.tsx`
- Create: `apps/web/src/ui/primitives/Status.tsx`
- Create: `apps/web/src/ui/primitives/SegmentedControl.tsx`
- Create/Modify: `apps/web/src/app/layout.tsx` as needed for production provider/theme wiring
- Test: `apps/web/tests/ui/astryx-boundary.test.ts`
- Test: `apps/web/tests/ui/primitives.test.tsx`

**Interfaces:**
- Consumes: Task 1 theme/tokens.
- Produces: the only production primitive import surface for future features.

- [ ] **Step 1: Write RED Astryx-boundary test**

Static test requirements:
```text
@astryxdesign/core and @astryxdesign/theme-neutral imports may exist only below apps/web/src/ui/
feature/app/motion modules must not import Astryx directly
```

- [ ] **Step 2: Write RED primitive behavior tests**

Verify semantic element choice, keyboard operation, visible focus contract, accessible names, disabled behavior, status-not-by-color-only behavior, and no hover-only functionality.

- [ ] **Step 3: Implement minimal wrappers**

Wrap Astryx only where it supplies useful accessibility/primitive behavior. Do not expose Astryx types/components as the product API if a project-owned prop contract is sufficient. Use PUBG Insight tokens for visual identity.

- [ ] **Step 4: Wire root provider/theme boundary**

Theme selection must support deterministic dark/light rendering and system preference without implementing account persistence from later phases.

- [ ] **Step 5: Verify Task 2**

Run UI tests/typecheck/build as applicable, ledger/checkpoint at GREEN boundary.

---

### Task 3: Motion architecture and reduced-motion foundation

**Files:**
- Create: `apps/web/src/motion/index.ts`
- Create: `apps/web/src/motion/config.tsx`
- Create: `apps/web/src/motion/patterns.ts`
- Create: `apps/web/src/motion/selection.tsx`
- Create: `apps/web/src/motion/expansion.tsx`
- Test: `apps/web/tests/motion/motion-boundary.test.ts`
- Test: `apps/web/tests/motion/reduced-motion.test.tsx`

**Interfaces:**
- Consumes: Phase 2 tokens and UI primitives.
- Produces: project-owned selection/spatial/data/expansion/navigation/progress/feedback motion patterns.

- [ ] **Step 1: Write RED direct-import gate**

Require all direct `motion` package imports to stay below `apps/web/src/motion/`.

- [ ] **Step 2: Write RED reduced-motion tests**

The test must prove reduced motion removes long spatial/count interpolation while preserving final state, focus, selection, expansion, and feedback information.

- [ ] **Step 3: Implement motion configuration and patterns**

Implement only protocol-approved categories. CSS handles short hover/focus/color/opacity transitions; Motion handles meaningful layout/shared/spatial/data transitions. Do not create a universal fade-up/reveal primitive.

- [ ] **Step 4: Verify Task 3**

Run motion tests/typecheck and checkpoint.

---

### Task 4: PUBG-object composition, responsive foundation, and deterministic states

**Files:**
- Create: `apps/web/src/ui/compositions/PlayerIdentityHeader.tsx`
- Create: `apps/web/src/ui/compositions/WeaponFocusFrame.tsx`
- Create: `apps/web/src/ui/compositions/MetricProvenanceStrip.tsx`
- Create: `apps/web/src/ui/compositions/StateNotice.tsx`
- Create: `apps/web/.storybook/main.ts`
- Create: `apps/web/.storybook/preview.tsx`
- Create: `apps/web/stories/Foundation.stories.tsx`
- Create: `apps/web/stories/FoundationStates.stories.tsx`
- Test: `apps/web/tests/ui/responsive-contract.test.ts`
- Test: `apps/web/tests/ui/state-matrix.test.tsx`

**Interfaces:**
- Consumes: Tasks 1-3 only; deterministic local fixture-like props, not live API calls.
- Produces: production-intended object compositions and Storybook evidence used for first visual golden.

- [ ] **Step 1: Write RED object-hierarchy/state tests**

Verify player → match/weapon → attachment → metric/provenance hierarchy is represented structurally and that applicable states include loading, cached+refreshing, partial, empty, sparse, normal, dense, error, stale, unknown item, and long name without fake progress or marketing copy.

- [ ] **Step 2: Implement product-specific compositions**

The compositions must remain recognizably PUBG analytics even if branding is removed. Repeated generic KPI cards are prohibited. `PlayerIdentityHeader`, `WeaponFocusFrame`, and provenance/state elements are reusable production building blocks, not mock dashboard widgets.

- [ ] **Step 3: Implement responsive composition changes**

390/1024/1440 layouts may reorder object/metric/action regions rather than merely scale. No horizontal overflow, hover-only controls, or clipped long names. Preserve 200% zoom usability.

- [ ] **Step 4: Add deterministic Storybook stories**

Stories use explicit deterministic props. No network, auth, random values, timers, or live PUBG calls. Dark/Light and applicable state variants must be directly selectable.

- [ ] **Step 5: Verify Task 4**

Run state/responsive tests and Storybook build; checkpoint only when deterministic.

---

### Task 5: First visual golden and UI executable gates

**Files:**
- Modify: `package.json`
- Modify: `apps/web/package.json`
- Modify: `tools/projectctl.py`
- Modify: `tests/test_projectctl.py`
- Create: `apps/web/tests/visual/foundation.spec.ts`
- Create: `apps/web/tests/visual/__snapshots__/**`
- Modify: `docs/quality/VISUAL_QA.md`
- Modify: `docs/quality/QUALITY_GATES.md`

**Interfaces:**
- Consumes: Task 4 deterministic Storybook scenes.
- Produces: protocol-owned `verify-ui`/`visual` executable validation and the first reviewed foundation golden.

- [ ] **Step 1: Write RED projectctl gate tests**

`verify-ui` must stop being a protocol stub and must validate UI boundary/static contract plus deterministic UI tests. `visual` must execute the canonical foundation visual suite rather than silently passing when no screenshots exist.

- [ ] **Step 2: Implement canonical visual matrix**

Capture deterministic final states for 390, 1024, and 1440 in both dark and light. Pixel golden runs use reduced motion. At least one long-name/state stress case is included. Intermediate animation frames are not golden baselines.

- [ ] **Step 3: Perform anti-generic visual review**

Reject the result if it depends on generic KPI grids, repeated rounded cards, decorative gradients/blobs, decorative icons, meaningless accent lines, filler copy, hover lift, or a layout transferable to unrelated SaaS by noun substitution.

- [ ] **Step 4: Verify visual and interaction separation**

Motion-enabled interaction outcome tests run separately from reduced-motion pixel goldens.

- [ ] **Step 5: Verify Task 5**

Require `projectctl verify-ui` GREEN, `projectctl visual` GREEN, canonical screenshots reviewed, and checkpoint.

---

### Task 6: Phase 2 production-quality foundation acceptance

**Files:**
- Modify: `docs/design/UI_UX_SYSTEM.md`
- Modify: `docs/design/MOTION_SYSTEM.md`
- Modify: `docs/design/RESPONSIVE_RULES.md`
- Modify: `docs/design/STATE_MATRIX.md`
- Modify: `docs/design/ANTI_GENERIC_RULES.md`
- Modify: `docs/quality/VISUAL_QA.md`
- Modify: `docs/quality/ACCESSIBILITY_QA.md` only when Phase 2 evidence clarifies the existing contract
- Modify: `.agent/workplan.json`
- Modify: `.agent/handoff.md`
- Create: `.agent/evidence/<phase2-evidence>.md`

**Interfaces:**
- Consumes: Tasks 1-5.
- Produces: terminal Phase 2 foundation and exact Phase 3 orchestration boundary.

- [ ] **Step 1: Run complete Phase 2 acceptance matrix**

Required fresh commands include:
```text
python tools/projectctl.py doctor
python tools/projectctl.py preflight
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-ui
python tools/projectctl.py visual
backend/.venv/Scripts/python.exe -m pytest -q backend/tests tests/test_projectctl.py
backend/.venv/Scripts/python.exe -m ruff check tools/projectctl.py tests/test_projectctl.py backend/src backend/tests
backend/.venv/Scripts/python.exe -m mypy --strict tools/projectctl.py backend/src backend/tests
corepack pnpm install --frozen-lockfile
uv sync --locked --project backend
corepack pnpm --filter @pubg-insight/web typecheck
corepack pnpm --filter @pubg-insight/web build
git diff --check
```

- [ ] **Step 2: Manual critical foundation QA**

Check keyboard, visible focus, 200% zoom, touch targets, no hover-only functionality, dark/light coherence, canonical responsive composition, reduced motion, long names, sparse/dense/error/stale/unknown states, and anti-generic heuristics.

- [ ] **Step 3: Confirm later-phase boundaries stayed intact**

No Phase 3 auth runtime, Phase 4 ingestion/backend persistence, Phase 5 live production flow, dependency drift, protocol modification, database reset, or fabricated API data is permitted.

- [ ] **Step 4: Terminalize only on fresh GREEN**

Mark all Phase 2 tasks DONE, set `current_task_id`/`current_step_id` to null, write final evidence/handoff, create final durable checkpoint, then require `python tools/projectctl.py verify-state` = `CHECKPOINT_MATCH`.

## Self-review result

- Phase 2 protocol coverage: tokens, typography, Astryx boundary, Motion system, responsive foundation, Storybook states, anti-generic baseline, and first visual golden are each mapped to executable tasks.
- No later-phase feature implementation is required for Phase 2 exit.
- Visual identity decisions are evidence-governed rather than delegated to arbitrary palette selection.
- Golden tests and motion interaction tests are deliberately separate.
- No placeholder/TBD implementation instructions remain.
