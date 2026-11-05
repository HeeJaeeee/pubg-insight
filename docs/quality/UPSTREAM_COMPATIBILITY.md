# PUBG Insight Upstream Compatibility

**Status:** Phase 0 baseline

2026-11-05 reconciliation: these are continuing compatibility requirements. Health/readiness does not prove live PUBG availability or current season/ranking correctness; see [current status](../CURRENT_STATUS.md) for dated observations and verification limits.

## PUBG data service
- Core quality gates use deterministic repository fixtures rather than live-service availability.
- Rate-limit and retry metadata from the upstream service is respected.
- Cached data remains available during upstream outages when valid to show.
- Partial and stale states are represented explicitly.
- Unknown item IDs do not stop ingestion.

## External account services
CI does not require live social providers or real transactional email. Provider-specific live checks are release smoke tests only.

## Dependency changes
Pinned dependency versions do not float with new releases. Updates are separate maintenance or security tasks with compatibility evidence and lockfile changes.

## Asset provenance
Official PUBG assets are curated into a local manifest and production subset. Core imagery does not depend on mutable remote hotlinks at runtime.
