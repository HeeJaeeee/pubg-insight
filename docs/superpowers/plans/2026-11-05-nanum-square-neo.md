# NanumSquare Neo Implementation Plan

> Execute inline in the existing checkout. This bounded typography configuration change uses the user's selected family; no delegation is needed.

**Goal:** Apply NanumSquare Neo to Korean, preserve existing English fonts and update the Korean queue notice; verify desktop/mobile rendering.

**Architecture:** Existing `next/font/local` boundary in `foundation/fonts.ts`; Korean-only unicode ranges route Hangul to Neo, while Latin retains the previous UI/display families. Original static webfonts preserve named weight semantics and complete modern Hangul coverage.

**Spec:** `docs/adr/0007-nanum-square-neo.md` and P18 typography amendment.

- [x] Record the current task and typography contract amendment before application edits.
- [x] Vendor five original WOFF2 faces and NAVER copyright/OFL; update `fonts.ts`, `V2Root.tsx`, `tokens.css` and the foundation lab's font description.
- [x] Extend the existing font-license gate to cover the selected fonts; run UI/type/build checks and preserve unrelated baseline findings.
- [x] Render representative Korean/English routes at 1400/375px in dark/light; verify fonts loaded, no overflow, primary controls and theme toggle.
- [ ] Checkpoint verified implementation; perform the already-authorized web-only release and live smoke; record exact release/rollback and restore the prior continuation pointer.

Constraints: no package/lock changes, backend/API/DB changes or motion redesign; preserve research and unrelated local data. Font sizes are adjusted only for observed wrapping/overflow.
