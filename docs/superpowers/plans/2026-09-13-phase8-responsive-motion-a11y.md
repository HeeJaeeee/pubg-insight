# Phase 8 Responsive, Motion, Accessibility, and Web Vitals Hardening Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** Implement task-by-task from the repository ledger (`.agent/workplan.json`). Because this checkout remains on an unborn `main` baseline, durable `.agent` checkpoints replace per-task Git commits; do not invent commits or reset the existing source tree.

**Goal:** Harden every accepted production surface across canonical 390/1024/1440 viewports and Dark/Light themes, enforce 200% zoom/reflow and >= 44px mobile touch targets, make keyboard navigation and semantic accessibility deterministic with visible focus and skip links, guarantee `prefers-reduced-motion` equivalence, and enforce reproducible production-build Web Vitals budgets.

**Architecture:** Frontend hardening operates across Next.js 16.3.4, React 19.2, TypeScript 5.9.3, Astryx UI primitive wrappers in `apps/web/src/ui/primitives/**`, project motion boundary in `apps/web/src/motion/**`, and Playwright 1.63.0 / Vitest 4.1.11 test suites. Performance testing audits the local production build (`next build` -> `next start`) without external network dependencies.

**Tech Stack:** Next.js 16.3.4, React 19.2, TypeScript 5.9.3, Astryx Core 0.4.0, Motion 13.2.0, TanStack Query 5.102.8, Playwright 1.63.0, Vitest 4.1.11, Python 3.12 / projectctl.

**Spec Reference:** `docs/superpowers/specs/2026-09-13-phase8-responsive-motion-a11y-design.md`

---

## Global Invariants & Constraints

- `parser_version=1.0.0` and `metric_definition_version=1.0.0` remain frozen.
- Zero changes to backend data formulas, API contracts, persistence schemas, or Better Auth ownership.
- Zero dependency or lockfile changes (`allow_dependency_change: false`).
- Zero database reset or migration rolling back (`allow_database_reset: false`).
- Prior accepted visual goldens (`apps/web/tests/visual/__snapshots__/**` and `tests/visual/phase*`) are strictly read-only.
- Phase 8 visual artifacts are isolated under `apps/web/tests/visual/phase8/**`.
- Every task runs RED test -> minimal production implementation -> GREEN verification.
- Exactly one subtask is `in_progress` at a time. Every durable boundary records fresh evidence and creates a checkpoint with `python tools/projectctl.py checkpoint`.
- `python tools/projectctl.py verify-state` must report `CHECKPOINT_MATCH` before handoff.

---

## Task & Step Breakdown

### P8-01: Hardening Contract & Baseline (CURRENT TASK)
- [x] **P8-01-01-fresh-baseline**: Run complete inherited quality gate matrix (all GREEN), inventory all production routes, canonical viewports, themes, and motion/performance surfaces. Evidence: `.agent/evidence/2026-09-15-phase8-p8-01-fresh-baseline.md`.
- [x] **P8-01-02-hardening-audit-freeze**: Deep audit of all CSS modules and components; identify sub-44px touch targets, table scroll keyboard gaps, invalid focus CSS, undefined `--color-status-danger` token, fake radio roles, and missing skip links. Evidence: `.agent/evidence/2026-09-15-phase8-p8-01-hardening-audit.md`.
- [ ] **P8-01-03-design-plan-freeze**: Freeze Phase 8 design specification, implementation plan, Web Vitals methodology, and frozen budgets. Evidence: `.agent/evidence/2026-09-15-phase8-p8-01-plan-frozen.md`.

---

### P8-02: Responsive & Reflow Hardening
- [ ] **P8-02-01-responsive-reflow-red**:
  - Add RED test `apps/web/tests/ui/responsive-hardening.test.tsx` asserting:
    - All interactive controls have computed height >= 44px on mobile viewports.
    - Container elements maintain `overflow-wrap: anywhere` and `min-width: 0`.
    - 200% zoom / 320px reflow causes zero horizontal page overflow.
    - Card headers and session lists wrap cleanly.
- [ ] **P8-02-02-css-reflow-fixes**:
  - In `statistics.module.css`: Update `.actionButton`, `.entryLink`, `.backLink` to `min-height: calc(var(--space-8) + var(--space-3))` (44px).
  - In `auth.module.css`: Add `flex-wrap: wrap; gap: var(--space-2);` to `.sectionHeader`, `.sessionItem`, and `.providerItem`.
  - In `account.module.css`: Ensure item links and meta badges reflow cleanly on 390px.
- [ ] **P8-02-03-touch-targets-controls**:
  - In `PlayerSearchForm.tsx`: Update `<select>` and `<input>` to `min-height: 44px`.
  - In `PlayerVerticalSlice.tsx`: Standardize weapon button pills and error retry buttons to >= 44px.
  - In `SavedComparisonActions.tsx`: Ensure rename and save inputs and buttons meet 44px minimum touch height and wrap into tiers.
- [ ] **P8-02-04-responsive-reflow-checkpoint**:
  - Verify all responsive Vitest tests pass.
  - Record evidence in `.agent/evidence/2026-09-15-phase8-p8-02-responsive-reflow.md`.
  - Advance ledger and create durable checkpoint.

---

### P8-03: Motion & Reduced-Motion Hardening
- [ ] **P8-03-01-motion-audit-red**:
  - Add RED test `apps/web/tests/motion/reduced-motion-equivalence.test.tsx` verifying:
    - Direct `motion/react` imports exist only in `apps/web/src/motion/**`.
    - Under `prefers-reduced-motion: reduce`, animations complete with 0s duration.
    - All state transitions render immediate, complete, readable data without layout shifts.
    - No prohibited patterns (blanket fade-up, hover lift, decorative parallax) exist.
- [ ] **P8-03-02-motion-boundary-verification**:
  - Ensure all motion primitives (`SelectionMotion`, `SharedSelectionMotion`, `ObjectTransition`, `ExpansionMotion`, `WeaponRenderTransition`, `MetricValueTransition`) strictly consume `useProjectReducedMotion()`.
  - Verify CSS transitions in modules respect reduced-motion token overrides.
- [ ] **P8-03-03-motion-checkpoint**:
  - Verify motion test suite passes.
  - Record evidence in `.agent/evidence/2026-09-15-phase8-p8-03-motion-hardening.md`.
  - Advance ledger and create durable checkpoint.

---

### P8-04: Keyboard, Focus & Semantic Accessibility Hardening
- [ ] **P8-04-01-a11y-contract-red**:
  - Add RED test `apps/web/tests/ui/a11y-hardening.test.tsx` verifying:
    - Root layout renders skip link `<a href="#main-content">본문으로 건너뛰기</a>`.
    - Every route contains `<main id="main-content">`.
    - Focus visible on `.itemLink` has valid CSS box-shadow matching `--focus-ring`.
    - Zero occurrences of undefined `--color-status-danger`.
    - Home page weapon badges have semantic, non-radio markup.
    - Table scroll containers have `tabIndex={0}`, `role="region"`, and `aria-label`.
- [ ] **P8-04-02-skip-link-landmarks**:
  - In `apps/web/src/app/layout.tsx`: Add accessible skip link targeting `#main-content`.
  - In `global.css`: Add styles for `.skipLink` (visually hidden until focused).
  - In all 7 route page files: Ensure `<main id="main-content">` is present.
- [ ] **P8-04-03-focus-ring-token-fixes**:
  - In `account.module.css`: Change `outline: 2px solid var(--focus-ring);` to `outline: 0; box-shadow: var(--focus-ring);`.
  - In `PlayerVerticalSlice.tsx` and `PlayerSearchForm.tsx`: Replace `var(--color-status-danger)` with `var(--color-danger)`.
- [ ] **P8-04-04-semantic-roles-truthfulness**:
  - In `apps/web/src/app/page.tsx`: Replace static `role="radiogroup"` / `role="radio"` with accessible informational markup.
  - In `PlayerVerticalSlice.tsx`: Add `role="toolbar"` and `aria-pressed={isSelected}` to weapon selector buttons.
- [ ] **P8-04-05-table-scroll-accessibility**:
  - In `DenseWeaponTable.tsx`, `DenseAttachmentTable.tsx`, `ComparisonMatrix.tsx`, `RecentPlacementChart.tsx`: Add `role="region"`, `tabIndex={0}`, and descriptive `aria-label` to `.tableWrap`.
- [ ] **P8-04-06-a11y-checkpoint**:
  - Verify all a11y tests pass.
  - Record evidence in `.agent/evidence/2026-09-15-phase8-p8-04-a11y-hardening.md`.
  - Advance ledger and create durable checkpoint.

---

### P8-05: Web Vitals Performance Hardening
- [ ] **P8-05-01-web-vitals-tooling**:
  - Implement Web Vitals measurement script / Playwright test `apps/web/tests/phase8-e2e/web-vitals.spec.ts`.
  - Configure PerformanceObserver for FCP, LCP, CLS, Navigation Timing for TTFB, and bundle audit.
- [ ] **P8-05-02-measure-baseline**:
  - Build Next.js production build (`pnpm build`).
  - Run lab performance test against local production server (`next start`).
  - Log baseline numbers against frozen budgets.
- [ ] **P8-05-03-performance-optimizations**:
  - Apply minimal targeted optimizations if any route exceeds budgets (image lazy loading, dynamic imports if needed, font display swap).
  - Ensure zero regressions in visual presentation or accessibility.
- [ ] **P8-05-04-performance-checkpoint**:
  - Verify all target routes satisfy frozen budgets: FCP <= 1500ms, LCP <= 2500ms, CLS <= 0.05, TTFB <= 500ms, Shared JS <= 250kB.
  - Record evidence in `.agent/evidence/2026-09-15-phase8-p8-05-web-vitals.md`.
  - Advance ledger and create durable checkpoint.

---

### P8-06: Phase 8 E2E, Visual Gate & Verification
- [ ] **P8-06-01-phase8-e2e-suite**:
  - Implement Playwright tests under `apps/web/tests/phase8-e2e/`:
    - `responsive-reflow.spec.ts`: Test 390/1024/1440 layout integrity and zero page overflow.
    - `keyboard-a11y.spec.ts`: Test keyboard focus sequence, skip link navigation, table scrolling.
- [ ] **P8-06-02-phase8-visual-suite**:
  - Create `apps/web/tests/visual/phase8/responsive-hardening.spec.ts` capturing separate Phase 8 snapshots.
  - Prior Phase 2/5/6/7 goldens remain read-only.
- [ ] **P8-06-03-verify-hardening-gate**:
  - Add `verify-hardening` command in `tools/projectctl.py` and test in `tests/test_projectctl.py`.
  - Gate runs typecheck, responsive Vitest, a11y Vitest, reduced-motion Vitest, Phase 8 E2E, and Web Vitals checks.
- [ ] **P8-06-04-e2e-visual-checkpoint**:
  - Run `python tools/projectctl.py verify-hardening` and confirm clean PASS.
  - Record evidence in `.agent/evidence/2026-09-15-phase8-p8-06-e2e-visual-gate.md`.
  - Advance ledger and create durable checkpoint.

---

### P8-07: Phase 8 Acceptance & Terminal Handoff
- [ ] **P8-07-01-full-regression-matrix**:
  - Execute complete inherited quality gate suite: `doctor`, `preflight`, `verify`, `verify-contract`, `verify-auth-schema`, `verify-auth`, `verify-security`, `verify-data`, `verify-ingestion`, `verify-ui`, `visual`, `verify-vertical-slice`, `verify-core-features`, `verify-detailed-statistics`, `verify-hardening`.
  - Confirm 100% GREEN across all gates.
- [ ] **P8-07-02-local-parity-verification**:
  - Verify Local Parity topology with `python tools/projectctl.py verify-parity`.
- [ ] **P8-07-03-final-acceptance-review**:
  - Review all responsive, motion, and accessibility outcomes against contract invariants.
- [ ] **P8-07-04-terminal-handoff**:
  - Write `.agent/evidence/2026-09-15-phase8-final-acceptance.md` and update `.agent/handoff.md`.
  - Advance all P8 tasks to `done`, set current pointers to `null`.
  - Confirm `python tools/projectctl.py verify-state` reports `CHECKPOINT_MATCH`.
