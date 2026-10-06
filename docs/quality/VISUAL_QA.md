# PUBG Insight Visual QA

**Status:** Phase 0 baseline

## Canonical matrix
Major UI routes are reviewed at:
- 390px dark/light
- 1024px dark/light
- 1440px dark/light

## Determinism
- visual tests use deterministic fixtures
- reduced motion is used for final-state pixel comparison
- intermediate animation frames are not golden baselines
- snapshot updates require intentional design change and explicit review

## Review checks
- hierarchy remains PUBG-specific after logo removal
- official asset aspect ratio/silhouette remains intact
- no clipping or overflow
- long names and sparse/dense data remain legible
- card/container use is structurally necessary
- copy and decoration pass anti-generic rules
- Dark and Light are independently coherent

Motion-enabled behavior is verified separately through interaction outcome tests.
