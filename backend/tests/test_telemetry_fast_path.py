"""The no-reserialize telemetry path must produce exactly what the string path produced."""
from __future__ import annotations

import json
import random

from pubg_insight.telemetry.combat import parse_combat_telemetry
from pubg_insight.telemetry.events import parse_telemetry_events


def _character(i: int) -> dict:
    return {"name": f"P{i}", "accountId": f"account.{i}", "teamId": i % 5, "health": 87.5,
            "location": {"x": i * 10.5, "y": i * 7.25, "z": 120.0}, "ranking": 0}


def _events(seed: int, count: int) -> list[dict]:
    rng = random.Random(seed)
    types = ["LogPlayerPosition", "LogPlayerAttack", "LogPlayerTakeDamage", "LogPlayerKillV2", "LogPlayerKill",
             "LogItemAttach", "LogItemDetach", "LogItemPickup", "LogMatchStart", "LogMatchEnd", "LogPlayerMakeGroggy", "LogPlayerCreate"]
    out = []
    for n in range(count):
        t = rng.choice(types)
        e = {"_T": t, "_D": f"2026-11-06T10:{n // 60 % 60:02d}:{n % 60:02d}.123Z", "common": {"isGame": 1.5}}
        e.update(attackId=n % 40, character=_character(n % 9), attacker=_character(n % 9), victim=_character((n + 1) % 9),
                 killer=_character(n % 9), weapon={"itemId": "Item_Weapon_AUG_C"}, parentItem={"itemId": "Item_Weapon_AUG_C"},
                 childItem={"itemId": "Item_Attach_Weapon_Muzzle_Compensator_Large_C"}, damage=rng.choice([0, 12.5, 33.3]),
                 damageTypeCategory="Damage_Gun", damageReason="HeadShot", isSuicide=False)
        out.append(e)
    out += out[:25]  # exact duplicates, counted by dedupe
    out.append({"_T": "LogPlayerAttack", "_D": "2026-11-06T11:00:00Z", "attacker": {"accountId": "ünï-ç"}, "weapon": {"itemId": "Item_X"}})
    return out


def _canonical(events: list[dict]) -> list[str]:
    return [json.dumps(e, sort_keys=True) for e in events]


def test_parsed_payload_path_equals_string_path():
    for seed in range(5):
        events = _events(seed, 400)
        strings = _canonical(events)
        assert parse_telemetry_events(strings, list(events)) == parse_telemetry_events(strings)


def test_mixed_string_and_dict_inputs_keep_old_behaviour():
    events = _events(9, 200)
    strings = _canonical(events)
    payloads: list[dict | None] = [e if i % 2 else None for i, e in enumerate(events)]
    assert parse_telemetry_events(strings, payloads) == parse_telemetry_events(strings)


def test_non_dict_payload_is_skipped_on_both_paths():
    strings = ["[1,2]", "7", json.dumps({"_T": "LogMatchEnd", "_D": "2026-11-06T12:00:00Z"})]
    assert parse_telemetry_events(strings, [None, None, None]) == parse_telemetry_events(strings)
    assert parse_telemetry_events(strings).ended_at == "2026-11-06T12:00:00Z"


def test_combat_parse_accepts_parsed_events_with_identical_result():
    events = _events(3, 500)
    assert parse_combat_telemetry(events) == parse_combat_telemetry(_canonical(events))


def test_environment_damage_is_compacted_without_changing_any_read():
    from pubg_insight.repositories.ingestion import compact_environment_damage
    from pubg_insight.telemetry.events import DamageEvidence

    def hit(attack, attacker, victim, damage, category="Damage_Gun", at="2026-11-06T10:00:00Z"):
        return DamageEvidence(attack, attacker, victim, damage, category, at)

    events = [hit(1, "account.a", "account.b", 30.0), hit(-1, "", "account.b", 0.4, "Damage_BlueZone", "2026-11-06T10:00:03Z"),
              hit(-1, "", "account.b", 0.4, "Damage_BlueZone", "2026-11-06T10:00:01Z"), hit(-1, "", "account.b", 7.5, "Damage_Groggy"),
              hit(-1, "", "account.c", 0.4, "Damage_BlueZone"), hit(2, "account.b", "account.a", 12.5)]
    compact = compact_environment_damage(events)

    def taken(rows, who):
        return round(sum(d.damage for d in rows if d.victim_account_id == who), 1)

    def dealt(rows, who):
        return sum(d.damage for d in rows if d.attacker_account_id == who and d.victim_account_id != who)

    assert [d for d in compact if d.attacker_account_id != ""] == [e for e in events if e.attacker_account_id != ""]
    assert len([d for d in compact if d.attacker_account_id == ""]) == 3  # (b, bluezone), (b, groggy), (c, bluezone)
    for who in ("account.a", "account.b", "account.c"):
        assert taken(compact, who) == taken(events, who)
        assert dealt(compact, who) == dealt(events, who)
    zone = next(d for d in compact if d.victim_account_id == "account.b" and d.damage_type_category == "Damage_BlueZone")
    assert zone.damage == 0.8 and zone.occurred_at == "2026-11-06T10:00:01Z" and zone.attack_id == -1
