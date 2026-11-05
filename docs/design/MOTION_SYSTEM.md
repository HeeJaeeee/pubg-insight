# PUBG Insight Motion System Baseline

**Status:** Phase 0 contract skeleton; implementation begins in Phase 2.

**Current scope — 2026-11-05:** the status above describes the original skeleton. Current Motion and GSAP implementations both stay inside `apps/web/src/motion/`, including `v2/`; [ADR 0003](../adr/0003-frontend-v2-armory-track.md) and [ART_DIRECTION §7](v2/ART_DIRECTION.md) record the accepted Armory timing exceptions. [P18 §3/§6](P18_UI_UX_CONTRACT.md) records the visible replay-demo autoplay and map-density reveal exceptions, with reduced-motion final-state equivalence. These scoped exceptions do not authorize blanket reveal, fake progress or unrelated ambient motion.

Motion is part of interaction architecture. It must communicate selection, spatial continuity, data change, expansion, navigation continuity, progress, or feedback.

## Ownership boundary
- Direct `motion` package imports belong in `apps/web/src/motion/`.
- Feature code consumes project motion primitives/patterns.
- CSS handles simple hover/focus/color/opacity/short transitions.
- Motion handles meaningful layout/shared/spatial/data transitions.

## Allowed categories
1. Selection Motion
2. Spatial Continuity
3. Data Transition
4. Expansion
5. Navigation Continuity
6. Progress
7. Feedback

## Prohibited patterns
- blanket section fade-up
- default card hover lift
- page-wide load count-up
- decorative parallax
- repeated scroll reveal
- arbitrary scale(1.02)
- fake progress percentages
- animation disconnected from real state

## Reduced motion
Global Motion configuration and CSS must respect `prefers-reduced-motion`.
Reduced-motion mode removes long spatial movement/parallax/count interpolation while preserving state, hierarchy, feedback, and information.

## Verification model
- Pixel golden tests use deterministic final states and reduced motion.
- Motion-enabled tests verify interaction outcomes and continuity behavior rather than unstable intermediate-frame screenshots.
