# Deterministic PUBG Fixture Strategy

This directory is the repository-owned deterministic source for parser/normalizer/analytics tests.

**Reconciled 2026-11-05:** the canonical set is materialized, with upstream provenance pinned in `manifest.json` (2026-09-09 verification). Fixture/analytics parser and metric provenance remains `1.0.0`/`1.0.0`; combat replay's separate `TELEMETRY_VERSION = 3` does not change that contract. See [current status](../../../docs/CURRENT_STATUS.md) for current verification boundaries.

## Rules
- Fixtures are small representative upstream-shaped payloads, not full production telemetry archives.
- Do not invent upstream field names to make tests convenient.
- Phase 1 captures/curates source-accurate representative payloads before parser formulas are frozen.
- Fixture data must not contain API keys, auth tokens, private user data, or unnecessary identifiers.
- Network access is not required for unit/contract/visual PR gates.
- Unknown IDs receive explicit deterministic fixtures and must not crash ingestion.
- Partial/missing-event scenarios receive explicit deterministic fixtures.

## Materialized canonical set
```text
player.json
season.json
ranked.json
match/
telemetry/
  attack.json
  attach.json
  detach.json
  damage.json
  kill.json
  match_end.json
  edge_unknown_id.json
  edge_duplicate.json
  edge_partial.json
```

The manifest declares these 13 canonical payload files; `backend/tests/test_fixture_replay.py` checks that declared set and its offline semantics. `ranked_current_tier.json` is an additional targeted ranked-summary regression fixture outside that manifest. The presence of these fixtures is not evidence of live upstream availability.

## Versioning
Each fixture set must identify the upstream/source snapshot or acquisition provenance and the parser/metric versions that consume it. Changes to fixture semantics are reviewed like contract changes; tests must never be made GREEN by silently replacing expected evidence.
