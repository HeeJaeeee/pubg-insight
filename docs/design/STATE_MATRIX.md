# PUBG Insight State Matrix Baseline

Every core screen/component must decide which of these states apply before implementation:

- Initial
- Loading
- Cached + Refreshing
- Partial
- Empty
- Sparse
- Normal
- Dense
- Error
- Stale
- Unknown Item
- Long Name
- Authenticated
- Unauthenticated
- Unauthorized

## Async rule
Do not block an entire page until all telemetry is ready. Preserve cached data during refresh and expose real incremental progress where it is actually known. Never invent fake percentages.

## Storybook rule
Phase 2 uses deterministic Storybook stories to isolate applicable edge states. Visual snapshots must not substitute for actual interaction/state tests.
