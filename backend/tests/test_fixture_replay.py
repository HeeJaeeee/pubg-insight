from __future__ import annotations

import json
from pathlib import Path

from pubg_insight.analytics.metrics import attachment_metrics, weapon_metrics
from pubg_insight.domain.match import MatchSample, SelectedMatch
from pubg_insight.telemetry.events import parse_telemetry_events
from pubg_insight.telemetry.state import reconstruct_attachment_states

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER = "account.0000000000000001"


def test_fixture_replay_proves_frozen_contract_offline() -> None:
    manifest = json.loads((FIXTURES / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["parser_version"] == "1.0.0"
    assert manifest["metric_definition_version"] == "1.0.0"
    declared = {entry["path"] for entry in manifest["fixtures"]}
    assert declared == {
        "player.json",
        "season.json",
        "ranked.json",
        "match/match.json",
        "telemetry/attack.json",
        "telemetry/attach.json",
        "telemetry/detach.json",
        "telemetry/damage.json",
        "telemetry/kill.json",
        "telemetry/match_end.json",
        "telemetry/edge_unknown_id.json",
        "telemetry/edge_duplicate.json",
        "telemetry/edge_partial.json",
    }

    attack = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))
    attach = json.loads((FIXTURES / "telemetry/attach.json").read_text(encoding="utf-8"))
    detach = json.loads((FIXTURES / "telemetry/detach.json").read_text(encoding="utf-8"))
    damage = json.loads((FIXTURES / "telemetry/damage.json").read_text(encoding="utf-8"))
    kill = json.loads((FIXTURES / "telemetry/kill.json").read_text(encoding="utf-8"))
    match_end = json.loads((FIXTURES / "telemetry/match_end.json").read_text(encoding="utf-8"))
    unknown = json.loads((FIXTURES / "telemetry/edge_unknown_id.json").read_text(encoding="utf-8"))
    duplicate = json.loads((FIXTURES / "telemetry/edge_duplicate.json").read_text(encoding="utf-8"))
    partial_raw = json.loads((FIXTURES / "telemetry/edge_partial.json").read_text(encoding="utf-8"))

    raw = attack + attach + detach + damage + kill + match_end
    events = parse_telemetry_events([json.dumps(event) for event in raw])

    assert events.ended_at == "2026-01-02T00:20:00Z"
    assert len(events.weapon_uses) == 2
    assert len(events.damage) == 4  # includes self-damage and bluezone exclusion cases
    assert len(events.kills) == 3  # includes suicide and unlinked-attack exclusion cases
    assert len(events.attachment_transitions) == 3

    # Player fixture: two referenced matches; match.json provides placement evidence (winPlace=3).
    player = json.loads((FIXTURES / "player.json").read_text(encoding="utf-8"))
    assert player["data"][0]["id"] == PLAYER
    match_doc = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    participants = [obj for obj in match_doc["included"] if obj["type"] == "participant"]
    assert participants[0]["attributes"]["stats"]["winPlace"] == 3
    assert participants[0]["attributes"]["stats"]["playerId"] == PLAYER

    sample = MatchSample(
        matches=[
            SelectedMatch(
                match_id=match_doc["data"]["id"],
                ended_at=match_doc["data"]["attributes"]["createdAt"],
                placement=participants[0]["attributes"]["stats"]["winPlace"],
                events=events,
            ),
            SelectedMatch(
                match_id=partial_raw["match_id"],
                ended_at=partial_raw["ended_at"],
                placement=partial_raw["placement"],
                events=parse_telemetry_events([]),
            ),
        ]
    )

    metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")
    assert metrics.sample_size == 2
    assert metrics.valid_match_count == 1
    assert metrics.partial_match_count == 1
    assert metrics.usage_match_count == 1
    assert metrics.usage_rate == 1.0
    assert metrics.kills == 1  # 100001-linked, non-suicide; suicide & unlinked 777777 excluded
    assert metrics.damage == 37.5  # 12.5 + 25.0; self-damage and bluezone excluded
    assert metrics.average_placement_when_used == 3.0
    assert metrics.top10_rate_when_used == 1.0
    assert metrics.parser_version == "1.0.0"
    assert metrics.metric_definition_version == "1.0.0"

    acog = attachment_metrics(sample, PLAYER, "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C")
    states = reconstruct_attachment_states(events.attachment_transitions)
    assert states.is_active(PLAYER, "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C", "2026-01-02T00:00:01Z")
    assert not states.is_active(
        PLAYER, "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C", "2026-01-02T00:00:20Z"
    )
    assert acog.attachment_usage_match_count == 1
    assert acog.attachment_usage_rate == 1.0

    suppressor = attachment_metrics(sample, PLAYER, "Item_Weapon_M416_C", "Item_Attach_Weapon_Muzzle_Suppressor_Large_C")
    # Suppressor attached at 00:00:02, after the M416 use point at 00:00:01: not active at use.
    assert suppressor.attachment_usage_match_count == 0
    assert suppressor.attachment_usage_rate == 0.0

    unknown_events = parse_telemetry_events([json.dumps(event) for event in unknown])
    unknown_metrics = weapon_metrics(
        MatchSample(
            matches=[
                SelectedMatch(
                    match_id="00000000-0000-0000-0000-000000000002",
                    ended_at="2026-01-02T00:20:00Z",
                    placement=2,
                    events=unknown_events,
                )
            ]
        ),
        PLAYER,
        "Item_Weapon_FutureNotInDictionary_C",
    )
    assert unknown_metrics.usage_match_count == 1
    assert unknown_metrics.weapon_item_id == "Item_Weapon_FutureNotInDictionary_C"

    duplicate_events = parse_telemetry_events([json.dumps(event) for event in duplicate])
    assert len(duplicate_events.weapon_uses) == 1
    assert len(duplicate_events.damage) == 1
    duplicate_metrics = weapon_metrics(
        MatchSample(
            matches=[
                SelectedMatch(
                    match_id="00000000-0000-0000-0000-000000000003",
                    ended_at="2026-01-02T00:20:00Z",
                    placement=6,
                    events=duplicate_events,
                )
            ]
        ),
        PLAYER,
        "Item_Weapon_M416_C",
    )
    assert duplicate_metrics.usage_match_count == 1
    assert duplicate_metrics.damage == 12.5

    empty_metrics = weapon_metrics(MatchSample(matches=[]), PLAYER, "Item_Weapon_M416_C")
    assert empty_metrics.usage_rate is None
    assert empty_metrics.average_placement_when_used is None
    assert empty_metrics.top10_rate_when_used is None
