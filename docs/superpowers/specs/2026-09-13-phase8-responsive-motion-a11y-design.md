# Phase 8 Responsive, Motion, Accessibility, and Web Vitals Hardening Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** user/orchestrator-issued Phase 8 design  
**Date:** 2026-09-15 KST  
**Task contract:** `P8-responsive-motion-a11y-hardening`  
**Source of truth:** `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md`, `docs/PRODUCT.md`, `docs/design/UI_UX_SYSTEM.md`, `docs/design/MOTION_SYSTEM.md`, `docs/design/RESPONSIVE_RULES.md`, `docs/quality/ACCESSIBILITY_QA.md`, `docs/quality/QUALITY_GATES.md`, and accepted Phase 0–7 evidence.

---

## 1. Goal & Principles

Phase 8 executes cross-cutting hardening of every accepted product surface across Phases 0 through 7. It elevates responsive behavior, keyboard and semantic accessibility, interaction motion, and production Web Vitals to production-grade quality without altering the accepted product architecture, database schema, or analytics semantics.

### Core Objectives:
1. **Responsive & Reflow Hardening**:
   - Harden every accepted production surface across the canonical **390px** (mobile portrait), **1024px** (tablet/laptop), and **1440px** (desktop) viewports in both **Dark** and **Light** themes.
   - Enforce **200% zoom / 320px reflow** compliance: zero horizontal page-level scrollbars, zero text truncation clipping, and zero content loss.
   - Enforce touch target accessibility: all interactive elements (buttons, links, inputs, selectors) must achieve >= 44px touch height on mobile/touch interfaces.
2. **Keyboard, Focus & Semantic Accessibility Hardening**:
   - Provide a deterministic skip link (`#main-content`) in the root layout to satisfy WCAG 2.4.1 (Bypass Blocks).
   - Ensure all interactive controls have visible, high-contrast focus rings (`--focus-ring`) and logical focus ordering.
   - Fix token evasions and CSS invalidities (e.g. invalid `outline: 2px solid var(--focus-ring)` and undefined `--color-status-danger`).
   - Remove misleading semantic roles (e.g. fake `role="radiogroup"` / `role="radio"` on static informational text).
   - Make dense data table scroll wrappers keyboard-focusable (`tabIndex={0}`, `role="region"`, `aria-label`).
3. **Meaningful Motion & Reduced-Motion Equivalence**:
   - Maintain strict motion ownership inside `apps/web/src/motion/**`.
   - Restrict animations strictly to the 7 approved categories: Selection, Spatial, Data, Expansion, Navigation, Progress, Feedback. Prohibit blanket fade-up, card hover lift, decorative parallax, and arbitrary scale entrances.
   - Guarantee `prefers-reduced-motion` equivalence: removing non-essential movement while preserving state change, complete information, and visual feedback with zero latency or jump.
4. **Reproducible Web Vitals Performance Baseline**:
   - Freeze a laboratory measurement methodology executed via Playwright against the Next.js production build (`next start`) on a local loopback port.
   - Enforce non-loosened performance budgets: FCP <= 1500ms, LCP <= 2500ms, CLS <= 0.05, TTFB <= 500ms, and Shared First-Load JS Bundle <= 250 kB.
5. **Phase 8 Visual & E2E Verification**:
   - Materialize separate Phase 8 visual artifacts under `apps/web/tests/visual/phase8/**` without modifying read-only Phase 2/5/6/7 goldens.
   - Materialize Phase 8 browser E2E under `apps/web/tests/phase8-e2e/**`.
   - Implement the executable `python tools/projectctl.py verify-hardening` quality gate.

---

## 2. Non-Goals & Invariants

To prevent scope creep and preserve stability, the following boundaries are strictly enforced:
- **No Feature Scope Expansion**: No new product screens, analytics metrics, formulas, or comparison modes.
- **No Schema or Database Reset**: Zero changes to PostgreSQL tables, Alembic revisions, Better Auth schema, or local database volumes.
- **No Dependency or Lockfile Changes**: `package.json`, `pnpm-lock.yaml`, `pyproject.toml`, and `uv.lock` are strictly read-only (`allow_dependency_change: false`).
- **No Modification of Prior Goldens**: Phase 2, 5, 6, and 7 visual goldens under `apps/web/tests/visual/__snapshots__/**` and `tests/visual/phase*` are immutable.
- **No Live Upstream PUBG Dependency**: Verification runs exclusively against repository fixtures, deterministic mocks, and local test servers.
- **No Loosening of Gates**: Verification gates must fail on RED checks. No assertions may be disabled or weakened to achieve green.

---

## 3. Detailed Technical Solutions by Dimension

### Dimension A: Responsive Layout, Touch Targets & Reflow

#### 1. Mobile Touch Targets (>= 44px)
- **Problem**:
  - In `statistics.module.css`, `.actionButton`, `.entryLink`, and `.backLink` have `min-height: 2.25rem` (36px).
  - In `PlayerSearchForm.tsx`, `<select>` and `<input>` have `height: "40px"`.
  - In `PlayerVerticalSlice.tsx`, weapon selection buttons and error action buttons lack minimum touch heights (~34px).
  - In `SavedComparisonActions.tsx`, input fields use `minHeight: "36px"` / `minHeight: "40px"`.
- **Solution**:
  - Update `statistics.module.css` to specify `min-height: calc(var(--space-8) + var(--space-3))` (44px, matching project primitive standards) or responsive touch scaling.
  - Standardize `PlayerSearchForm.tsx` controls to `min-height: 44px`.
  - Ensure weapon selector pill buttons, detail navigation links, and comparison management controls meet the 44px touch target floor on touch viewports (`@media (max-width: 768px)` and pointer: coarse).

#### 2. Dense Table Keyboard Containment & Scroll Region
- **Problem**:
  - Scrollable dense tables in `DenseWeaponTable.tsx`, `DenseAttachmentTable.tsx`, `ComparisonMatrix.tsx`, and `RecentPlacementChart.tsx` use `<div className={styles.tableWrap}>`.
  - Keyboard users cannot scroll these tables horizontally because the container is not in the focus sequence.
- **Solution**:
  - Render `.tableWrap` as a keyboard-accessible region:
    ```tsx
    <div
      className={styles.tableWrap}
      role="region"
      tabIndex={0}
      aria-label={`${tableTitle} (좌우 방향키로 표 스크롤 가능)`}
    >
      <table className={styles.table} ...>
    ```
  - Ensure focused state of the table container receives a clean `:focus-visible` ring.

#### 3. Flex Wrapping & 200% Zoom Reflow
- **Problem**:
  - In `auth.module.css`, `.sectionHeader`, `.sessionItem`, and `.providerItem` use `display: flex; justify-content: space-between; align-items: center;` without wrapping.
  - In `SavedComparisonActions.tsx`, list items squeeze text, draft input, and rename/delete buttons on 390px screens.
  - In `statistics.module.css`, `.chartLayout` has `grid-template-columns: minmax(0, 1.4fr) minmax(17rem, 0.6fr);`, which risks horizontal overflow at 200% zoom.
- **Solution**:
  - Add `flex-wrap: wrap; gap: var(--space-2);` to `.sectionHeader`, `.sessionItem`, and `.providerItem`.
  - Re-structure `SavedComparisonActions.tsx` items so item details and action buttons wrap into clean vertical tiers on narrow viewports.
  - Ensure `.chartLayout` stacks (`grid-template-columns: 1fr;`) on viewports <= 56rem (896px) or under 200% zoom.

---

### Dimension B: Keyboard Navigation, Focus & Semantic Accessibility

#### 1. Skip to Main Content Link & Landmark Hierarchy
- **Problem**:
  - `apps/web/src/app/layout.tsx` lacks a skip navigation link.
  - Screen reader and keyboard users must step through header links on every page transition.
  - Pages use `<main>` without an explicit `id="main-content"`.
- **Solution**:
  - Add an accessible skip link at the very beginning of `RootLayout`:
    ```tsx
    <a href="#main-content" className="skipLink">
      본문으로 건너뛰기
    </a>
    ```
  - Style the skip link in `global.css`: visually hidden by default (`position: absolute; transform: translateY(-100%);`), visible on `:focus-visible` at top-left with high contrast.
  - Add `id="main-content"` and `tabIndex={-1}` to `<main>` landmarks across all routes (`page.tsx`, `login/page.tsx`, `signup/page.tsx`, `reset-password/page.tsx`, `account/page.tsx`, `players/[platform]/[playerName]/page.tsx`, `players/[platform]/[playerName]/statistics/page.tsx`).

#### 2. Focus Ring Contract & Fix for Invalid CSS
- **Problem**:
  - In `account.module.css` (line 107): `outline: 2px solid var(--focus-ring);` is invalid syntax because `--focus-ring` is a multi-part `box-shadow` value. Browsers discard this rule, leaving `.itemLink` with no visible focus outline.
- **Solution**:
  - Correct to the project focus contract:
    ```css
    .itemLink:focus-visible {
      outline: 0;
      box-shadow: var(--focus-ring);
      border-radius: var(--radius-sm);
    }
    ```

#### 3. Token Integrity: Undefined Variable Fix
- **Problem**:
  - `PlayerVerticalSlice.tsx` and `PlayerSearchForm.tsx` reference `var(--color-status-danger)`.
  - `tokens.css` defines `--color-danger`, not `--color-status-danger`.
- **Solution**:
  - Replace all occurrences of `var(--color-status-danger)` with `var(--color-danger)`.
  - Add an automated governance test verifying that no stylesheet or component references undefined CSS variables.

#### 4. Truthful Semantic Roles
- **Problem**:
  - In `apps/web/src/app/page.tsx`, static informational text listing supported weapons (M416, SCAR-L, AWM) uses `role="radiogroup"` and `role="radio"`.
- **Solution**:
  - Replace with semantic, truthful HTML:
    ```tsx
    <div className={styles.supportedWeapons} aria-label="분석 지원 무기 안내">
      <span>분석 지원 무기:</span>
      <span className={styles.weaponBadge}>M416</span>
      <span>·</span>
      <span className={styles.weaponBadge}>SCAR-L</span>
      <span>·</span>
      <span className={styles.weaponBadge}>AWM</span>
    </div>
    ```

#### 5. Interactive Control Semantics
- **Problem**:
  - In `PlayerVerticalSlice.tsx`, weapon selection buttons lack state announcements.
- **Solution**:
  - Wrap the button group in `<div role="toolbar" aria-label="무기 선택">`.
  - Add `aria-pressed={isSelected}` and descriptive `aria-label` to each button.

---

### Dimension C: Meaningful Motion & Reduced-Motion Equivalence

#### 1. Approved Motion Patterns
Motion remains strictly bounded to the 7 approved categories:
1. **Selection Motion**: Checkmark reveals, pill highlights (`SelectionMotion`, `SharedSelectionMotion`).
2. **Spatial Continuity**: Visual stage weapon transitions (`WeaponRenderTransition`).
3. **Data Transition**: Metric value changes inside clipped frames (`MetricValueTransition`).
4. **Expansion**: Accordion content / detailed breakdowns (`ExpansionMotion`).
5. **Navigation Continuity**: Smooth view switching.
6. **Progress**: Determinate loading / parsing indicators.
7. **Feedback**: Form submit state, error and success acknowledgments.

#### 2. Reduced-Motion Functional Equivalence
- When `prefers-reduced-motion: reduce` is detected:
  - All spatial translations (`x`, `y`, `scale`) are zeroed (`distance: 0`).
  - Duration is collapsed to `0` (or `0.01ms` in CSS).
  - Elements immediately snap to their final layout position and opacity.
  - Final text, numbers, and selected states remain 100% accessible and readable.

---

### Dimension D: Web Vitals Lab Measurement Methodology & Budgets

#### 1. Measurement Architecture
- **Environment**: Next.js production server (`next build` -> `next start`) served locally on port `3100`.
- **Execution**: Automated Playwright script (`apps/web/tests/phase8-e2e/web-vitals.spec.ts` / `tools/measure_web_vitals.mjs`).
- **Metric Extraction**:
  - **TTFB**: `window.performance.getEntriesByType('navigation')[0].responseStart - requestStart`
  - **FCP**: `PerformanceObserver` capturing `first-contentful-paint`
  - **LCP**: `PerformanceObserver` capturing `largest-contentful-paint`
  - **CLS**: `PerformanceObserver` summing `layout-shift` entries (`!entry.hadRecentInput`)
  - **Shared Bundle Size**: Analysis of `.next/build-manifest.json` first-load JS size.

#### 2. Frozen Performance Budgets
| Metric | Frozen Budget | Route Scope |
|---|---|---|
| **TTFB** | <= 500 ms | All target routes (`/`, `/login`, `/account`, `/players/...`, `/statistics`) |
| **FCP** | <= 1500 ms | All target routes |
| **LCP** | <= 2500 ms | All target routes |
| **CLS** | <= 0.05 | All target routes |
| **Shared First-Load JS** | <= 250 kB | Next.js shared build bundle |

---

### Dimension E: Verification Gate & Test Topology

#### 1. Unit & Component Tests
- `apps/web/tests/ui/responsive-hardening.test.tsx`: Tests 390/1024/1440 layout classes, 200% zoom reflow, and touch target heights (>= 44px).
- `apps/web/tests/ui/a11y-hardening.test.tsx`: Tests skip links, landmark hierarchy, focus visibility, token integrity, and table scroll region accessibility.
- `apps/web/tests/motion/reduced-motion-equivalence.test.tsx`: Tests zero-latency transition and information equivalence under reduced motion.

#### 2. Phase 8 Playwright E2E Suite
- Directory: `apps/web/tests/phase8-e2e/`
  - `responsive-reflow.spec.ts`: Visual overflow and reflow checks across canonical viewports.
  - `keyboard-a11y.spec.ts`: Full keyboard navigation traversal, focus traps check, skip link behavior.
  - `web-vitals.spec.ts`: Production build Web Vitals budget enforcement.
- Config: `apps/web/playwright.phase8.config.ts`.

#### 3. Separate Phase 8 Visual Suite
- Directory: `apps/web/tests/visual/phase8/`
  - `responsive-hardening.spec.ts`: Visual snapshots for 390, 1024, and 1440 viewports in Dark and Light themes across primary and dense-statistics routes.
  - Existing Phase 2, 5, 6, and 7 visual goldens remain untouched.

#### 4. Executable Projectctl Gate
- Command: `python tools/projectctl.py verify-hardening`
- Executes:
  1. Frontend typecheck (`tsc --noEmit`)
  2. Responsive & A11y Vitest hardening tests
  3. Reduced-motion equivalence Vitest tests
  4. Token integrity & CSS governance tests
  5. Phase 8 Playwright E2E suite
  6. Phase 8 Visual golden suite
  7. Production build Web Vitals verification
