# ADR 0010 — Compact attacker-less damage evidence

Status: accepted for new ingestion 2026-11-07 (owner asked for a change that slows storage growth). Back-fill of stored rows is a separate, not yet approved step.

## Problem

The database grows about 5.2 MB per fully analysed match (48 GB for 9,316 full matches, 106 M evidence rows). `damage_evidence` is the largest table (22 GB, 54.9 M rows). A sample of 27,471 rows showed that 74% have an empty `attacker_account_id`: environment damage (blue zone, fall, bleeding, groggy) recorded once per tick per player.

## Evidence that those rows are only read as sums

Every reader of `damage_evidence` was checked (`services/product.py`, `analytics/metrics.py`, `services/weapon_ranking.py`, `repositories/ingestion.py::load_persisted_match`):

* damage dealt, hit counts and weapon ranking all require `attacker_account_id == <player>` (non-empty) and an `attack_id` linked to a weapon use;
* the only read that includes attacker-less rows is `damage_taken = sum(damage where victim == me)`.

## Decision

On persist, damage events with an empty attacker are stored as one row per `(match, victim, damage_type_category)` with the summed damage, `attack_id = -1`, the earliest `occurred_at`, and fingerprint `sha256("dmgenv-<victim>-<category>")`. Events with an attacker keep one row per event and their existing fingerprint. Before inserting, the persist deletes the match's attacker-less rows, so a re-persist replaces rather than doubles them.

Served numbers do not change: per-victim sums are identical (float sum order aside, results are rounded to one decimal) and no other read touches those rows. The parser (`parse_telemetry_events`, golden fixture replay) is unchanged; only the persisted representation changes.

Expected effect on new matches: `damage_evidence` rows per match fall from about 5,900 to about 1,600; roughly 1.7 MB of the 5.2 MB per match, about one third of growth, and fewer rows to insert in the persist step.

## Not done here

* Existing rows are untouched, so stored matches keep raw per-tick rows (both forms give the same sums). Reclaiming the roughly 16 GB they occupy needs a back-fill (aggregate, delete, then a table rewrite or `pg_repack`; a rewrite locks the table and needs free space of the new size). It needs its own backup, window and approval.
* Other levers stay open: the 32-match first-analysis window, storing weapon-use and attachment rows only for relevant players (the ranking reads all players' weapon rows), retention of old evidence (telemetry cannot be re-downloaded after about 14 days, so it is not reversible).

## Risks

* A future reader that needs individual environment-damage ticks (a damage timeline) cannot get them from new rows. The raw ticks remain only in the telemetry, which expires.
* Mixed representation during the transition: readers must keep summing, never count rows.
