from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from pubg_insight.analytics.metrics import (
    attachment_metrics,
    weapon_metrics,
)
from pubg_insight.domain.match import MatchSample, SelectedMatch
from pubg_insight.telemetry.events import (
    AttachmentTransition,
    DamageEvidence,
    KillEvidence,
    NormalizedEvents,
    WeaponUseEvidence,
    parse_telemetry_events,
)
from pubg_insight.telemetry.state import reconstruct_attachment_states

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"

PLAYER = "account.0000000000000001"
PLAYER_NAME = "WiskyNINJA"


def _use(match: str, weapon: str, attack_id: int, t: str) -> dict[str, Any]:
    return {
        "_T": "LogPlayerAttack",
        "_D": t,
        "attackId": attack_id,
        "fireWeaponStackCount": 1,
        "attacker": {"accountId": PLAYER, "name": PLAYER_NAME},
        "attackType": "Weapon",
        "weapon": {"itemId": weapon},
    }


def _damage(
    match: str, attack_id: int, damage: float, t: str, attacker: str = PLAYER, victim: str = "account.victim"
) -> dict[str, Any]:
    return {
        "_T": "LogPlayerTakeDamage",
        "_D": t,
        "attackId": attack_id,
        "attacker": {"accountId": attacker, "name": "attacker-name"},
        "victim": {"accountId": victim, "name": "victim-name"},
        "damageTypeCategory": "Damage_Gun",
        "damageReason": "TorsoShot",
        "damage": damage,
        "damageCauserName": "Player_Weapon",
    }


def _kill(
    match: str, attack_id: int, t: str, killer: str = PLAYER, victim: str = "account.victim", suicide: bool = False
) -> dict[str, Any]:
    event: dict[str, Any] = {
        "_T": "LogPlayerKillV2",
        "_D": t,
        "attackId": attack_id,
        "killer": {"accountId": killer, "name": "killer-name"},
        "victim": {"accountId": victim, "name": "victim-name"},
    }
    if suicide:
        event["isSuicide"] = True
    return event


def _attach(t: str, weapon: str, attachment: str, character: str = PLAYER) -> dict[str, Any]:
    return {
        "_T": "LogItemAttach",
        "_D": t,
        "character": {"accountId": character, "name": "character-name"},
        "parentItem": {"itemId": weapon},
        "childItem": {"itemId": attachment},
    }


def _detach(t: str, weapon: str, attachment: str, character: str = PLAYER) -> dict[str, Any]:
    return {
        "_T": "LogItemDetach",
        "_D": t,
        "character": {"accountId": character, "name": "character-name"},
        "parentItem": {"itemId": weapon},
        "childItem": {"itemId": attachment},
    }


def _events(*raw: dict[str, Any]) -> NormalizedEvents:
    return parse_telemetry_events([json.dumps(event) for event in raw])


class TestParseTelemetryEvents:
    def test_parses_attack_damage_kill_attach_detach_and_match_end(self) -> None:
        events = _events(
            _use("m1", "Item_Weapon_M416_C", 1, "2026-01-01T00:00:01Z"),
            _damage("m1", 1, 12.5, "2026-01-01T00:00:02Z"),
            _kill("m1", 1, "2026-01-01T00:00:03Z"),
            _attach("2026-01-01T00:00:00Z", "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C"),
            {"_T": "LogMatchEnd", "_D": "2026-01-01T00:10:00Z"},
        )

        assert events.weapon_uses == (
            WeaponUseEvidence(
                attack_id=1,
                player_account_id=PLAYER,
                weapon_item_id="Item_Weapon_M416_C",
                occurred_at="2026-01-01T00:00:01Z",
            ),
        )
        assert events.damage == (
            DamageEvidence(
                attack_id=1,
                attacker_account_id=PLAYER,
                victim_account_id="account.victim",
                damage=12.5,
                damage_type_category="Damage_Gun",
                occurred_at="2026-01-01T00:00:02Z",
            ),
        )
        assert events.kills == (
            KillEvidence(attack_id=1, killer_account_id=PLAYER, victim_account_id="account.victim", is_suicide=False),
        )
        assert events.attachment_transitions == (
            AttachmentTransition(
                player_account_id=PLAYER,
                weapon_item_id="Item_Weapon_M416_C",
                attachment_item_id="Item_Attach_Weapon_Upper_ACOG_01_C",
                attached=True,
                occurred_at="2026-01-01T00:00:00Z",
            ),
        )
        assert events.ended_at == "2026-01-01T00:10:00Z"

    def test_ignores_unrelated_events_without_failing(self) -> None:
        events = _events(
            {"_T": "LogSwimStart", "_D": "2026-01-01T00:00:00Z", "character": {"accountId": PLAYER}},
            {"_T": "LogHeal", "_D": "2026-01-01T00:00:01Z", "character": {"accountId": PLAYER}, "item": {}, "healamount": 10},
        )

        assert events.weapon_uses == ()
        assert events.damage == ()
        assert events.kills == ()
        assert events.attachment_transitions == ()
        assert events.ended_at is None

    def test_invalid_json_fragment_is_reported_not_swallowed(self) -> None:
        with pytest.raises(json.JSONDecodeError):
            parse_telemetry_events(["{not-json"])


class TestWeaponMetrics:
    def test_two_matches_usage_rate_kills_damage_placement(self) -> None:
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=3,
                    events=_events(
                        _use("match-1", "Item_Weapon_M416_C", 1, "2026-01-02T00:00:01Z"),
                        _use("match-1", "Item_Weapon_M416_C", 2, "2026-01-02T00:00:02Z"),
                        _damage("match-1", 1, 12.5, "2026-01-02T00:00:03Z"),
                        _damage("match-1", 2, 7.5, "2026-01-02T00:00:04Z"),
                        _kill("match-1", 1, "2026-01-02T00:00:05Z"),
                    ),
                ),
                SelectedMatch(
                    match_id="match-2",
                    ended_at="2026-01-01T00:00:00Z",
                    placement=12,
                    events=_events(_use("match-2", "Item_Weapon_M416_C", 7, "2026-01-01T00:00:01Z")),
                ),
            ]
        )

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.usage_match_count == 2
        assert metrics.valid_match_count == 2
        assert metrics.usage_rate == 1.0
        # count metrics: attacks 1, 2 (match-1) + 7 (match-2); hits = linked damage events 1, 2
        assert metrics.attack_count == 3
        assert metrics.hit_count == 2
        assert metrics.kills == 1
        assert metrics.damage == 20.0
        assert metrics.average_placement_when_used == 7.5
        assert metrics.top10_rate_when_used == 0.5

    def test_zero_denominator_and_sparse_sample_nulls(self) -> None:
        sample = MatchSample(matches=[])

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.usage_match_count == 0
        assert metrics.valid_match_count == 0
        assert metrics.usage_rate is None
        assert metrics.average_placement_when_used is None
        assert metrics.top10_rate_when_used is None
        assert metrics.sample_size == 0

    def test_partial_match_excluded_from_weapon_denominator(self) -> None:
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=5,
                    events=_events(_use("match-1", "Item_Weapon_M416_C", 1, "2026-01-02T00:00:01Z")),
                ),
                SelectedMatch(
                    match_id="match-empty",
                    ended_at="2026-01-01T00:00:00Z",
                    placement=8,
                    events=_events(),
                ),
            ]
        )

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.sample_size == 2
        assert metrics.valid_match_count == 1
        assert metrics.partial_match_count == 1
        assert metrics.usage_rate == 1.0

    def test_self_damage_and_zone_damage_not_attributed(self) -> None:
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=5,
                    events=_events(
                        _use("match-1", "Item_Weapon_M416_C", 1, "2026-01-02T00:00:01Z"),
                        _damage("match-1", 1, 12.5, "2026-01-02T00:00:02Z"),
                        _damage("match-1", 1, 99.0, "2026-01-02T00:00:03Z", victim=PLAYER),
                        {
                            "_T": "LogPlayerTakeDamage",
                            "_D": "2026-01-02T00:00:04Z",
                            "attackId": 999,
                            "attacker": {"accountId": "account.zone"},
                            "victim": {"accountId": "account.victim"},
                            "damageTypeCategory": "Damage_BlueZone",
                            "damageReason": "Bluezone",
                            "damage": 4.0,
                            "damageCauserName": "BlueZone",
                        },
                    ),
                )
            ]
        )

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.damage == 12.5

    def test_suicide_kill_and_unlinked_kill_not_counted(self) -> None:
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=5,
                    events=_events(
                        _use("match-1", "Item_Weapon_M416_C", 1, "2026-01-02T00:00:01Z"),
                        _kill("match-1", 1, "2026-01-02T00:00:02Z", suicide=True),
                        _kill("match-1", 555, "2026-01-02T00:00:03Z"),
                    ),
                )
            ]
        )

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.kills == 0

    def test_duplicate_event_fragment_not_double_counted(self) -> None:
        use = _use("match-1", "Item_Weapon_M416_C", 1, "2026-01-02T00:00:01Z")
        damage = _damage("match-1", 1, 12.5, "2026-01-02T00:00:02Z")
        kill = _kill("match-1", 1, "2026-01-02T00:00:03Z")
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=5,
                    events=parse_telemetry_events(
                        [json.dumps(use), json.dumps(damage), json.dumps(kill), json.dumps(use), json.dumps(damage), json.dumps(kill)]
                    ),
                )
            ]
        )

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.usage_match_count == 1
        assert metrics.damage == 12.5
        assert metrics.kills == 1

    def test_duplicate_match_id_kept_once(self) -> None:
        def match(match_id: str) -> SelectedMatch:
            return SelectedMatch(
                match_id=match_id,
                ended_at="2026-01-02T00:00:00Z",
                placement=5,
                events=_events(_use(match_id, "Item_Weapon_M416_C", 1, "2026-01-02T00:00:01Z")),
            )

        sample = MatchSample(matches=[match("match-1"), match("match-1")])

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_M416_C")

        assert metrics.sample_size == 1
        assert metrics.usage_match_count == 1

    def test_unknown_weapon_id_remains_replayable_bucket(self) -> None:
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=5,
                    events=_events(_use("match-1", "Item_Weapon_NotInDictionary_C", 1, "2026-01-02T00:00:01Z")),
                )
            ]
        )

        metrics = weapon_metrics(sample, PLAYER, "Item_Weapon_NotInDictionary_C")

        assert metrics.usage_match_count == 1
        assert metrics.weapon_item_id == "Item_Weapon_NotInDictionary_C"
        assert metrics.weapon_item_id != "UNKNOWN"


class TestAttachmentState:
    def test_reconstructs_active_attachment_at_use_point(self) -> None:
        states = reconstruct_attachment_states(
            _events(
                _attach("2026-01-01T00:00:00Z", "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C"),
                _detach("2026-01-01T00:00:10Z", "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C"),
            ).attachment_transitions
        )

        assert states.is_active(
            player_account_id=PLAYER,
            weapon_item_id="Item_Weapon_M416_C",
            attachment_item_id="Item_Attach_Weapon_Upper_ACOG_01_C",
            at="2026-01-01T00:00:05Z",
        )
        assert not states.is_active(
            player_account_id=PLAYER,
            weapon_item_id="Item_Weapon_M416_C",
            attachment_item_id="Item_Attach_Weapon_Upper_ACOG_01_C",
            at="2026-01-01T00:00:15Z",
        )

    def test_no_transitions_means_not_active_not_assumed(self) -> None:
        states = reconstruct_attachment_states(())

        assert not states.is_active(
            player_account_id=PLAYER,
            weapon_item_id="Item_Weapon_M416_C",
            attachment_item_id="Item_Attach_Weapon_Upper_ACOG_01_C",
            at="2026-01-01T00:00:05Z",
        )


class TestAttachmentMetrics:
    def test_usage_counts_use_points_with_active_attachment(self) -> None:
        weapon = "Item_Weapon_M416_C"
        acog = "Item_Attach_Weapon_Upper_ACOG_01_C"
        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="match-1",
                    ended_at="2026-01-02T00:00:00Z",
                    placement=4,
                    events=_events(
                        _attach("2026-01-02T00:00:00Z", weapon, acog),
                        _use("match-1", weapon, 1, "2026-01-02T00:00:05Z"),
                        _detach("2026-01-02T00:00:10Z", weapon, acog),
                        _use("match-1", weapon, 2, "2026-01-02T00:00:15Z"),
                    ),
                ),
                SelectedMatch(
                    match_id="match-2",
                    ended_at="2026-01-01T00:00:00Z",
                    placement=9,
                    events=_events(_use("match-2", weapon, 3, "2026-01-01T00:00:05Z")),
                ),
            ]
        )

        metrics = attachment_metrics(sample, PLAYER, weapon, acog)
        weapon_m = weapon_metrics(sample, PLAYER, weapon)

        assert weapon_m.usage_match_count == 2
        assert metrics.attachment_usage_match_count == 1
        assert metrics.attachment_usage_rate == 0.5
        assert metrics.average_placement_when_used == 4.0
        assert metrics.top10_rate_when_used == 1.0

    def test_attachment_zero_weapon_usage_denominator_is_null(self) -> None:
        sample = MatchSample(matches=[])

        metrics = attachment_metrics(sample, PLAYER, "Item_Weapon_M416_C", "Item_Attach_Weapon_Upper_ACOG_01_C")

        assert metrics.attachment_usage_rate is None
