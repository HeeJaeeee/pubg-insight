# Deterministic PUBG Fixture Strategy

This directory is the repository-owned deterministic source for parser/normalizer/analytics tests.

## Rules
- Fixtures are small representative upstream-shaped payloads, not full production telemetry archives.
- Do not invent upstream field names to make tests convenient.
- Phase 1 captures/curates source-accurate representative payloads before parser formulas are frozen.
- Fixture data must not contain API keys, auth tokens, private user data, or unnecessary identifiers.
- Network access is not required for unit/contract/visual PR gates.
- Unknown IDs receive explicit deterministic fixtures and must not crash ingestion.
- Partial/missing-event scenarios receive explicit deterministic fixtures.

## Planned canonical set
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
```

## Versioning
Each fixture set must identify the upstream/source snapshot or acquisition provenance and the parser/metric versions that consume it. Changes to fixture semantics are reviewed like contract changes; tests must never be made GREEN by silently replacing expected evidence.
