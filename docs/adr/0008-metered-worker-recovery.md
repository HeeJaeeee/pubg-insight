# ADR 0008 — Metered worker isolation and transaction boundaries

Status: Accepted by user 2026-11-06. Source implementation only; production activation is separate.

## Decision

Player discovery and summary refresh use `pubg-insight-metered`, served by one ordinary RQ worker. One other worker consumes `pubg-insight` and `pubg-insight-backfill`. Existing queued/scheduled jobs retain their IDs and consumers. No custom parent dequeue or heartbeat code is introduced.

Background client acquisition waits up to 65 seconds, longer than the 61-second local window including slack. Contention can still exhaust that bounded wait. RQ then uses at most three retries with `max(retry_after or 60, 60 * 2**attempt) + 0..5s`. Shared job-ID cooldown also delays a new enqueue after final rate-limit failure. Player timeout is 180 seconds; summaries allow 600 seconds for multiple metered requests. Other transient failures retain their existing retry intervals.

Repository `release_for_upstream()` commits the explicit short read/pending unit and closes the SQLAlchemy session, returning its connection. The reusable lightweight Session handle starts a new transaction only after HTTP/telemetry/normalization finishes. Discovery commits before fan-out; stats/spatial backfill fetches everything before atomic writes. Pending markers are short durable transactions; rows older than 600 seconds are eligible for recovery, and errors resolve unresolved rows without overwriting complete data.

Producer status/cooldown/enqueue admission is serialized by a bounded Redis job-ID lock, including delayed admission, to preserve retry metadata under concurrent stale reads. Short pending/header/failure transitions use conditional upserts; failures compare their returned pending timestamp so a late attempt cannot overwrite a different attempt's renewed marker or a completed result.

Evidence uses 500-row conflict-ignore inserts with the existing primary keys/fingerprints. PostgreSQL gains a nonunique `(platform, lower(player_name))` index via concurrent additive migration `20261106_0011`. API response definitions, parser/metric versions, app/auth ownership and runtime dependency pins remain unchanged.

## Release and rollback

Synchronize host worker configuration before using the backend adapter, preserving its independent Web pin and unrelated settings. The adapter rejects a missing metered service before mutation and activates/checks exactly one container for each worker service, its image and RQ registration health. Rollback runs both consumers using the previous backend image; the queue names are arguments to the ordinary RQ CLI and all job function paths already existed in that image. This preserves consumers for newly queued/scheduled metered jobs without deleting or migrating queues. Do not restore an old Compose file that removes the metered consumer while those jobs remain.

Old image rollback restores old application behavior, including its shorter budget wait, and is recovery from a bad release rather than certification of the CPU fix. Production CPU, PostgreSQL query plans and Linux RQ timing require separate runtime verification.
