# PUBG Insight Data Definitions Baseline

**Status:** Phase 1 frozen normalized-domain and metric contract. Upstream evidence is pinned in `.agent/evidence/2026-09-09-phase1-p1-02-upstream-evidence.md`.

**Current reading (2026-11-05):** the Phase 1 weapon/attachment formulas and versions below remain frozen. Spatial replay, map aggregates and global ranking are separate extensions; they do not rename or silently revise the original metrics. See [CURRENT_STATUS.md](CURRENT_STATUS.md) for release and verification limits.

## Contract versions
- `parser_version`: `1.0.0` (normalized-telemetry parser semantics defined in this document)
- `metric_definition_version`: `1.0.0` (weapon/attachment formulas defined in this document)

Any semantic change to normalization or formulas requires a version increment, test updates, and fresh evidence. Provenance fields are therefore `parser_version=1.0.0` / `metric_definition_version=1.0.0` for every Phase 1 aggregate.

### Separate spatial telemetry version

`backend/src/pubg_insight/telemetry/combat.py` uses `TELEMETRY_VERSION=3` (`38f1e95`); this is distinct from both `1.0.0` constants in `analytics/metrics.py`. Spatial v3 uses the event clock from `LogMatchStart`, records living ground movement rather than corpse/redeploy-flight samples, and exposes all `death_times` for respawn-aware replay. The route gate is 5 seconds (upstream positions arrive about every 10 seconds with jitter), capped at 240 route points per player and 240 zone samples. Do not describe the gate as a guaranteed 5-second upstream cadence.

Minimum served spatial version is 2. Old v2 rows stay available; only matches within the 13-day reparse window are eligible for repair because older upstream telemetry may be gone. The web interpolates gaps for living v3 players; legacy rows retain the conservative 60-second gap hold (`c1b7070`, `ReplayView.tsx`). Historical map/mode validation cannot certify absent Paramo/Haven/event-mode samples.

## Upstream evidence rule
Normalized fields are derived only from the authoritative vocabulary pinned in the upstream-evidence file (official PUBG `api-documentation-content` and `api-assets`, pinned blob SHAs). A needed upstream field/event shape that cannot be traced to those sources is a BLOCKED condition; fabricating it is prohibited. Raw upstream payload shapes are never public API/UI contracts.

## Analysis window and eligibility
- Primary recent-match window: at most the 32 most-recent eligible matches per player query.
- Eligible match: a match with completion evidence (`ended_at`, from `LogMatchEnd` event timestamp `_D`) and placement evidence for the analyzed player. All game modes are eligible in metric definition v1; mode filtering, if ever introduced, is a new metric version.
- Window selection: eligible matches sorted by `ended_at` descending, newest first, limited to 32. `window_start` = oldest included match `ended_at`; `window_end` = newest included match `ended_at`. Fewer than 32 eligible matches is a valid sparse sample when provenance exposes it.
- The UI must expose sample/window context in Detailed Statistics where a metric could otherwise be misread as population-wide. Recent-32 statistics are sample statistics of that player's matches, never population-wide claims.

## Required provenance for aggregated results
Every persisted or API-served aggregate must carry:
- `sample_size`: number of matches selected into the requested analysis sample (after windowing)
- `valid_match_count`: selected matches with sufficient required evidence for the metric family (see per-family rules)
- `partial_match_count`: selected matches missing required telemetry/evidence; `sample_size = valid_match_count + partial_match_count`
- `window_start`, `window_end`
- `updated_at`: runtime freshness timestamp, filled by the serving layer, not by pure analytics
- `parser_version`, `metric_definition_version`

## Normalized domain contract (wire names are upstream; internal names are ours)
The normalized layer separates upstream wire names from analytics objects. Internal concepts and their upstream evidence:

| Internal concept | Upstream evidence (verbatim field names) |
|---|---|
| player reference | `Character.accountId`, `Character.name`; participant `playerId`/`name` |
| match reference | `MatchId` (telemetry `LogMatchDefinition.MatchId`, match object `id`) |
| match result / placement | `GameResult.rank` (telemetry), participant `stats.winPlace` |
| weapon reference | `Item.itemId` in `LogPlayerAttack.weapon`; raw upstream ID always retained |
| attachment reference | `Item.itemId` in `LogItemAttach`/`LogItemDetach` `childItem`; raw upstream ID always retained |
| weapon-use evidence | `LogPlayerAttack` (`attackId`, `attacker`, `weapon`) |
| damage evidence | `LogPlayerTakeDamage` (`attackId`, `attacker`, `victim`, `damage`, `damageTypeCategory`) — `damage` is net damage after armor, 1.0 damage = 1.0 health |
| kill evidence | `LogPlayerKillV2` (`attackId`, `killer`, `victim`, `isSuicide`) and tournament `LogPlayerKill` (`attackId`, `killer`, `victim`) |
| attachment state transition | `LogItemAttach`/`LogItemDetach` (`character`, `parentItem` = weapon, `childItem` = attachment) |
| match framing | `LogMatchStart`, `LogMatchEnd` (`_D` timestamps) |
| partial/unknown marker | internal marker; see rules below |

Event identity/dedup key: the fully normalized event content itself. Two identical normalized events (same type, `_D`, and all evidence fields) are one event; the second is a duplicate fragment recorded as an issue and never double-counted.

## Weapon metrics (metric definition `1.0.0`)
Evidence chain: `attackId` links `LogPlayerAttack` (weapon use) with `LogPlayerTakeDamage` (damage) and `LogPlayerKillV2`/`LogPlayerKill` (kills). Attribution is always by this attack chain plus actor identity, never by inventory or equip presence.

- `usage_match_count`: distinct valid matches in which normalized `LogPlayerAttack` evidence proves the player used the weapon (`attacker.accountId` = player, `weapon.itemId` = weapon). Numerator: distinct match count; evidence: attack events.
- `valid_match_count` (weapon family): selected matches that contain at least one weapon-use evidence event for the analyzed player and placement evidence for the player. A selected match with zero attack events for the player is partial for this family (conservative: absence of attack evidence is treated as missing evidence, not as proof of non-use).
- `usage_rate`: `usage_match_count / valid_match_count`; `null` when `valid_match_count == 0` (zero-denominator rule).
- `kills`: normalized kill events where `killer.accountId` = player and `attackId` links to an attack with this weapon. `isSuicide` kills are retained as evidence but excluded from weapon kill counts. Kill events without attack linkage are not attributed to any weapon. Kill credit in v1 is the `killer` field of `LogPlayerKillV2`/`LogPlayerKill`.
- `damage`: sum of `LogPlayerTakeDamage.damage` where `attacker.accountId` = player, the victim is not the player (self-damage excluded), and `attackId` links to an attack with this weapon. Environmental/zone damage has no weapon-attack linkage and therefore cannot be misattributed. Summation is over events processed in deterministic order (match order, then `_D`, then event order); no rounding in the pure layer.
- `average_placement_when_used`: mean placement over usage matches (matches contributing to `usage_match_count`); `null` when `usage_match_count == 0`. Descriptive sample statistic only.
- `top10_rate_when_used`: `(usage matches with placement <= 10) / usage_match_count`; `null` when `usage_match_count == 0`. Descriptive sample statistic only.
- Placement-oriented outputs must never be described as causal weapon effectiveness or population-wide performance.

## Global weapon ranking (`GET /api/v1/weapons/ranking`, definition `1.0.0`)
Same attack-chain evidence and per-player rules as the weapon metrics above, summed over every stored real-matchmaking match (`official`/`competitive`, solo/duo/squad incl. FPP, `ingestion_status = complete`, telemetry v2+), AI accounts (`ai.%`) excluded.

- `uses`: distinct (match, player) pairs with weapon-use evidence for the weapon = per-player `usage_match_count` summed over players.
- `class_share`: `uses / sum(uses of all weapons in the same class)`, computed in the web layer from the registry class (AR, SMG, SR, DMR, SG). Sums to 100% inside a class. It is a share of weapon-user records, not of players: one player-match using two weapons counts in both. The per-player `usage_rate` (always 100%) is not used here.
- `kills`, `damage`, `attacks`: per-player rules above, summed. `kills_per_use = kills / uses`, `damage_per_use = damage / uses`.
- `avg_placement`, `top10_rate`: over (match, player) uses that have a placement. Descriptive only, never causal.
- Sample: qualifying complete matches this site collected, including public searches as well as tracked players; the query is not restricted to member-tracked accounts and does not represent all of PUBG. A weapon with fewer than 30 uses is hidden. Cache 6 h.

- Serving (`services/weapon_ranking.py`): fresh for 6 h, stale retained up to 48 h while a background recomputation runs. Cold results explicitly report not-ready; computation is off the request path and guarded by a cross-process Redis marker (`737a756`, `68941c1`). These serving states do not change the metric formulas.

## Per-map overview (`GET /api/v1/maps`, `/api/v1/maps/{map_name}`)

Added by `64e0894`, implemented in `services/map_overview.py`. The sample is complete stored real matchmaking (`official`/`competitive`, solo/duo/squad including FPP, spatial telemetry version ≥2), not all PUBG matches. AI accounts are excluded from player-position/combat aggregates. There is no extrapolation to a population-wide hot-drop ranking.

- Landing and death coordinates are grouped into 100 m cells (`CELL_CM=10000`); UI layers use log-scaled density steps and one layer at a time.
- Sample size below 30 matches is marked thin. The response also carries collection range, kill-distance statistics and a top-ten weapon table; no invented place names are inferred from cell positions.
- List cache TTL is 1 h; per-map overview TTL is 6 h. The nine lobby map keys are explicitly bounded in source; unknown keys produce `MAP_NOT_FOUND`.

## Member archive and rank history

Added by `af90a8c`: `archive/store.py` tracks a member's default player plus up to ten newest favorites, deduplicated. The six-hour sweep queues discovery and saves ranked snapshots; it preserves collected match data rather than promising recovery of already expired upstream matches. `/api/v1/me/archive` reports stored complete-match counts and last-check timestamps. `/api/v1/me/rank-history` is owner-scoped to tracked players, accepts 7–365 days (default 120), and returns the stored seasonal snapshots. It does not fabricate unobserved historical rank points.

## Attachment metrics (metric definition `1.0.0`)
Attachment analytics evaluate weapon+attachment state, not inventory presence.

- Active attachment state: reconstructed per player and parent weapon from ordered `LogItemAttach`/`LogItemDetach` transitions. An attachment is active on a weapon at time `T` iff the latest transition for that (player, weapon, attachment) with transition time `<= T` is an attach. Transition ordering is deterministic: sort by (`_D` timestamp, then original event order within the match).
- Qualifying use point: a weapon-use evidence event (`LogPlayerAttack`) for the player with that weapon.
- `attachment_usage_match_count`: distinct matches containing a qualifying use point at which that attachment is active on the used weapon.
- `attachment_usage_rate`: `attachment_usage_match_count / weapon_usage_match_count` for the analyzed weapon and sample; `null` when the denominator is zero.
- `average_placement_when_used` / `top10_rate_when_used` (attachment family): placement statistics over attachment-usage matches only; `null` on zero denominators.
- Missing attach/detach evidence yields partial/unknown state, never invented certainty: if a match's attachment transitions are absent, attachment metrics for that match contribute nothing rather than assuming any state.

## Duplicate, partial, unknown, and zero-denominator rules
- Duplicate telemetry fragments (identical normalized event content) collapse to one event; duplicates are recorded as issues and never double-count. Duplicate match ingestion (same `match_id` twice in one sample) keeps the first occurrence deterministically.
- Partial matches are surfaced in `partial_match_count` and excluded from the valid denominators that require the missing evidence.
- Unknown item IDs are data, not parser failures: preserve the raw upstream ID, classify as `UNKNOWN` (or keep raw-ID-keyed buckets when the event lacks category information), continue aggregation, and retain provenance for later reclassification. Phase 1 does not invent upstream `category`/`subCategory` value vocabularies; identity is the raw ID.
- Zero denominators produce `null` metrics with full provenance, never `0`, never division errors.

## Weapon/attachment evidence model summary
All weapon/attachment analytics derive from normalized telemetry evidence per the formulas above. Minimum product outputs: weapon usage-match count, usage rate, kills, damage, placement-oriented performance; attachment usage rate and placement-oriented performance.

## Raw telemetry retention boundary
- Do not model the production database as an archive of complete raw telemetry payloads.
- Keep normalized fields and derived values required by the product.
- Repository fixtures are small deterministic representative event fragments.
- Diagnostic live telemetry may be inspected outside normal PR gates but is not the deterministic test source.

## Identity and user data
Application persistence refers to Better Auth users only by opaque `auth_subject`.
FastAPI must not duplicate password, OAuth token, Better Auth session, or auth-table state.

## Schema ownership
- `auth`: Better Auth migration/write owner.
- `app`: FastAPI/SQLAlchemy/Alembic migration/write owner.

Direct cross-schema write coupling is prohibited.

## Patch-note changes (extractor `1.0.0`, ADR-0005)

- Source is the official Korean notice only. A `PatchChange` carries:
  - `group`: the official section title.
  - `items`: weapon names, or a weapon class such as `LMG`.
  - `stat`.
  - `before`: present only when the notice states it.
  - `after`: value or relative change, with qualifiers such as 약, 최대 and 최소 preserved verbatim.
  - `direction`.
  - `source_line`: the exact visible line.
- `direction` is decided by a fixed polarity table, checked in order:
  - A time unit (초) always means lower is better.
  - Higher is better: 반동 제어, 피해량, 데미지, 발사 속도, 연사, 탄속, 장탄.
  - Lower is better: 반동, 탄 퍼짐, 재장전, 전환 시간.
- Availability changes (스폰) are always `adjusted`. Any stat not in the table is `adjusted`.
- New-weapon spec lines are `new`.
- Scope (D3): buff/nerf only for weapons and attachments. Vehicles, maps and systems appear only as section titles.
- Unstructured weapon-region lines block auto-publish. Developer comments are excluded from extraction and review.

## Change rule
This document freezes Phase 1 metric semantics. Later phases may extend outputs, but any change to an existing formula, eligibility, evidence, duplicate/partial/unknown semantics, or window semantics requires a `metric_definition_version` increment and fresh deterministic evidence.
