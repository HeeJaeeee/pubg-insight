from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from pubg_insight.domain.ingestion import (
    IngestionIssue,
    MatchSnapshot,
    NormalizedMatchBundle,
    ParticipantSnapshot,
    PlayerSnapshot,
)
from pubg_insight.pubg.errors import PubgNormalizationError, PubgPrivacyProtectedError
from pubg_insight.pubg.normalizer import (
    normalize_match_bundle,
    normalize_match_document,
    normalize_player_document,
)

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"


def test_normalize_player_document_from_pinned_fixture() -> None:
    raw = json.loads((FIXTURES / "player.json").read_text(encoding="utf-8"))
    player = normalize_player_document(raw)

    assert isinstance(player, PlayerSnapshot)
    assert player.account_id == PLAYER_ID
    assert player.player_name == "WiskyNINJA"
    assert player.platform == "steam"
    assert player.match_ids[:2] == (
        "00000000-0000-0000-0000-000000000001",
        "00000000-0000-0000-0000-000000000002",
    )


def test_normalize_player_bounds_match_ids_to_window() -> None:
    raw: dict[str, Any] = {
        "data": [
            {
                "type": "player",
                "id": PLAYER_ID,
                "attributes": {"name": "WiskyNINJA", "shardId": "steam"},
                "relationships": {
                    "matches": {
                        "data": [{"type": "match", "id": f"match-{i:03d}"} for i in range(50)]
                    }
                },
            }
        ]
    }
    player = normalize_player_document(raw, max_matches=32)
    assert len(player.match_ids) == 32
    assert player.match_ids[0] == "match-000"
    assert player.match_ids[31] == "match-031"


def test_privacy_protected_stub_without_id_is_its_own_error() -> None:
    # live shape for a protected account: no id, no matches, isPrivacyProtected set
    stub = {"data": [{"type": "player", "attributes": {"name": "Hidden", "shardId": "steam", "isPrivacyProtected": True}}]}
    with pytest.raises(PubgPrivacyProtectedError):
        normalize_player_document(stub)
    # without the flag a missing id is still a malformed document
    stub["data"][0]["attributes"]["isPrivacyProtected"] = False
    with pytest.raises(PubgNormalizationError):
        normalize_player_document(stub)


def test_normalize_player_malformed_identity_fails() -> None:
    # Missing ID
    with pytest.raises(PubgNormalizationError):
        normalize_player_document({"data": [{"type": "player", "attributes": {"name": "Test"}}]})

    # Missing attributes / name
    with pytest.raises(PubgNormalizationError):
        normalize_player_document({"data": [{"type": "player", "id": "account.1", "attributes": {}}]})

    # Missing platform/shardId when not explicitly passed
    with pytest.raises(PubgNormalizationError):
        normalize_player_document(
            {"data": [{"type": "player", "id": "account.1", "attributes": {"name": "Test"}}]}
        )


def test_normalize_match_document_from_pinned_fixture() -> None:
    raw = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    match = normalize_match_document(raw)

    assert isinstance(match, MatchSnapshot)
    assert match.match_id == "00000000-0000-0000-0000-000000000001"
    assert match.platform == "steam"
    assert match.created_at == "2026-01-02T00:00:00Z"
    assert match.telemetry_url.startswith("https://telemetry-cdn.pubg.com/")
    assert len(match.participants) >= 1

    participant = match.participants[0]
    assert isinstance(participant, ParticipantSnapshot)
    assert participant.account_id == PLAYER_ID
    assert participant.player_name == "WiskyNINJA"
    assert participant.placement == 3


def test_normalize_match_malformed_identity_fails() -> None:
    # Missing match ID
    with pytest.raises(PubgNormalizationError):
        normalize_match_document(
            {"data": {"type": "match", "attributes": {"createdAt": "2026-01-02T00:00:00Z"}}}
        )

    # Missing createdAt
    with pytest.raises(PubgNormalizationError):
        normalize_match_document(
            {"data": {"type": "match", "id": "match-1", "attributes": {"shardId": "steam"}}}
        )

    # Missing telemetry asset URL
    with pytest.raises(PubgNormalizationError):
        normalize_match_document(
            {
                "data": {
                    "type": "match",
                    "id": "match-1",
                    "attributes": {"createdAt": "2026-01-02T00:00:00Z", "shardId": "steam"},
                },
                "included": [],
            }
        )


def test_normalize_match_bundle_preserves_frozen_semantics_and_version() -> None:
    match_doc = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))

    attack = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))
    attach = json.loads((FIXTURES / "telemetry/attach.json").read_text(encoding="utf-8"))
    detach = json.loads((FIXTURES / "telemetry/detach.json").read_text(encoding="utf-8"))
    damage = json.loads((FIXTURES / "telemetry/damage.json").read_text(encoding="utf-8"))
    kill = json.loads((FIXTURES / "telemetry/kill.json").read_text(encoding="utf-8"))
    match_end = json.loads((FIXTURES / "telemetry/match_end.json").read_text(encoding="utf-8"))

    raw_events = attack + attach + detach + damage + kill + match_end
    bundle = normalize_match_bundle(match_doc, raw_events)

    assert isinstance(bundle, NormalizedMatchBundle)
    assert bundle.parser_version == "1.0.0"
    assert bundle.match.match_id == "00000000-0000-0000-0000-000000000001"
    assert bundle.match.ended_at == "2026-01-02T00:20:00Z"
    assert len(bundle.events.weapon_uses) == 2
    assert len(bundle.events.damage) == 4
    assert len(bundle.events.kills) == 3
    assert len(bundle.events.attachment_transitions) == 3


def test_normalize_match_bundle_records_issues_for_duplicates() -> None:
    match_doc = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    duplicate = json.loads((FIXTURES / "telemetry/edge_duplicate.json").read_text(encoding="utf-8"))

    bundle = normalize_match_bundle(match_doc, duplicate)

    assert bundle.parser_version == "1.0.0"
    # Duplicate fragment must not double count: 2 identical attacks in duplicate fixture become 1
    assert len(bundle.events.weapon_uses) == 1
    assert len(bundle.events.damage) == 1
    # Ingestion issue recorded for duplicates
    duplicate_issues = [i for i in bundle.issues if i.issue_code == "DUPLICATE_TELEMETRY_EVENT"]
    assert len(duplicate_issues) >= 1
    assert all(isinstance(issue, IngestionIssue) for issue in bundle.issues)
