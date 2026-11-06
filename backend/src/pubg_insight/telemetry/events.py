from __future__ import annotations

import json
from dataclasses import dataclass
from typing import TypeVar

T = TypeVar("T")


@dataclass(frozen=True)
class WeaponUseEvidence:
    attack_id: int
    player_account_id: str
    weapon_item_id: str
    occurred_at: str


@dataclass(frozen=True)
class DamageEvidence:
    attack_id: int
    attacker_account_id: str
    victim_account_id: str
    damage: float
    damage_type_category: str
    occurred_at: str


@dataclass(frozen=True)
class KillEvidence:
    attack_id: int
    killer_account_id: str
    victim_account_id: str
    is_suicide: bool


@dataclass(frozen=True)
class AttachmentTransition:
    player_account_id: str
    weapon_item_id: str
    attachment_item_id: str
    attached: bool
    occurred_at: str


@dataclass(frozen=True)
class NormalizedEvents:
    weapon_uses: tuple[WeaponUseEvidence, ...]
    damage: tuple[DamageEvidence, ...]
    kills: tuple[KillEvidence, ...]
    attachment_transitions: tuple[AttachmentTransition, ...]
    ended_at: str | None


@dataclass(frozen=True)
class Deduplicated[T]:
    values: tuple[T, ...]
    duplicate_count: int


_EVIDENCE_TYPES = frozenset({"LogPlayerAttack", "LogPlayerTakeDamage", "LogPlayerKillV2", "LogPlayerKill", "LogItemAttach", "LogItemDetach"})


def deduplicate[T](kind: str, values: list[tuple[str, T]]) -> Deduplicated[T]:
    seen: set[tuple[str, str]] = set()
    unique: list[T] = []
    duplicates = 0
    for content, value in values:
        key = (kind, content)
        if key in seen:
            duplicates += 1
            continue
        seen.add(key)
        unique.append(value)
    return Deduplicated(tuple(unique), duplicates)


def _character_account_id(payload: dict[str, object], key: str) -> str:
    character = payload.get(key)
    if isinstance(character, dict):
        account_id = character.get("accountId")
        if isinstance(account_id, str):
            return account_id
    return ""


def _item_id(payload: dict[str, object], key: str) -> str:
    item = payload.get(key)
    if isinstance(item, dict):
        item_id = item.get("itemId")
        if isinstance(item_id, str):
            return item_id
    return ""


def _int_field(payload: dict[str, object], key: str) -> int:
    value = payload.get(key)
    return value if isinstance(value, int) else -1


def parse_telemetry_events(raw_events: list[str], payloads: list[dict[str, object] | None] | None = None) -> NormalizedEvents:
    """Extract weapon, damage, kill and attachment evidence.

    `payloads[i]`, when given, is the already-parsed form of `raw_events[i]` and `raw_events[i]` is its canonical
    `json.dumps(..., sort_keys=True)` string, so the event is neither re-parsed nor re-serialized; the canonical
    string is the dedupe/evidence content. Events that carry no evidence are never serialized again.
    """
    weapon_uses: list[tuple[str, WeaponUseEvidence]] = []
    damage: list[tuple[str, DamageEvidence]] = []
    kills: list[tuple[str, KillEvidence]] = []
    attachments: list[tuple[str, AttachmentTransition]] = []
    ended_at: str | None = None

    for index, raw in enumerate(raw_events):
        known = payloads[index] if payloads is not None else None
        payload = known if known is not None else json.loads(raw)
        if not isinstance(payload, dict):
            continue
        event_type = payload.get("_T")
        raw_occurred_at = payload.get("_D")
        occurred_at = raw_occurred_at if isinstance(raw_occurred_at, str) else ""
        if event_type not in _EVIDENCE_TYPES:
            if event_type == "LogMatchEnd" and isinstance(payload.get("_D"), str):
                ended_at = payload["_D"]
            continue
        content = raw if known is not None else json.dumps(payload, sort_keys=True)

        if event_type == "LogPlayerAttack":
            weapon_uses.append(
                (
                    content,
                    WeaponUseEvidence(
                        attack_id=_int_field(payload, "attackId"),
                        player_account_id=_character_account_id(payload, "attacker"),
                        weapon_item_id=_item_id(payload, "weapon"),
                        occurred_at=occurred_at,
                    ),
                )
            )
        elif event_type == "LogPlayerTakeDamage":
            raw_damage = payload.get("damage")
            raw_category = payload.get("damageTypeCategory")
            damage.append(
                (
                    content,
                    DamageEvidence(
                        attack_id=_int_field(payload, "attackId"),
                        attacker_account_id=_character_account_id(payload, "attacker"),
                        victim_account_id=_character_account_id(payload, "victim"),
                        damage=float(raw_damage) if isinstance(raw_damage, (int, float)) else 0.0,
                        damage_type_category=raw_category if isinstance(raw_category, str) else "",
                        occurred_at=occurred_at,
                    ),
                )
            )
        elif event_type in {"LogPlayerKillV2", "LogPlayerKill"}:
            kills.append(
                (
                    content,
                    KillEvidence(
                        attack_id=_int_field(payload, "attackId"),
                        killer_account_id=_character_account_id(payload, "killer"),
                        victim_account_id=_character_account_id(payload, "victim"),
                        is_suicide=bool(payload.get("isSuicide", False)),
                    ),
                )
            )
        elif event_type in {"LogItemAttach", "LogItemDetach"}:
            attachments.append(
                (
                    content,
                    AttachmentTransition(
                        player_account_id=_character_account_id(payload, "character"),
                        weapon_item_id=_item_id(payload, "parentItem"),
                        attachment_item_id=_item_id(payload, "childItem"),
                        attached=event_type == "LogItemAttach",
                        occurred_at=occurred_at,
                    ),
                )
            )
        elif event_type == "LogMatchEnd" and isinstance(payload.get("_D"), str):
            ended_at = payload["_D"]

    return NormalizedEvents(
        weapon_uses=deduplicate("attack", weapon_uses).values,
        damage=deduplicate("damage", damage).values,
        kills=deduplicate("kill", kills).values,
        attachment_transitions=deduplicate("transition", attachments).values,
        ended_at=ended_at,
    )
