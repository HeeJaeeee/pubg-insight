from __future__ import annotations

from dataclasses import dataclass

from pubg_insight.domain.match import MatchSample
from pubg_insight.telemetry.state import reconstruct_attachment_states

PARSER_VERSION = "1.0.0"
METRIC_DEFINITION_VERSION = "1.0.0"


@dataclass(frozen=True)
class WeaponMetrics:
    weapon_item_id: str
    usage_match_count: int
    valid_match_count: int
    partial_match_count: int
    sample_size: int
    usage_rate: float | None
    kills: int
    damage: float
    average_placement_when_used: float | None
    top10_rate_when_used: float | None
    parser_version: str
    metric_definition_version: str
    # Count metrics (additive): distinct LogPlayerAttack attack ids fired with the weapon, and
    # LogPlayerTakeDamage events on other players linked to those attacks. Unlike usage_rate —
    # usage/valid over the same matches, therefore always 1.0 — these vary per weapon.
    attack_count: int = 0
    hit_count: int = 0


def weapon_metrics(sample: MatchSample, player_account_id: str, weapon_item_id: str) -> WeaponMetrics:
    matches = sample.unique_matches()
    sample_size = len(matches)

    usage_matches: list[int] = []
    valid_match_count = 0
    kills = 0
    damage = 0.0
    attack_count = 0
    hit_count = 0

    for match in matches:
        events = match.events
        uses = [
            use
            for use in events.weapon_uses
            if use.player_account_id == player_account_id and use.weapon_item_id == weapon_item_id
        ]
        if not uses:
            continue
        valid_match_count += 1
        usage_matches.append(match.placement) if match.placement is not None else usage_matches.append(9999)

        used_attack_ids = {use.attack_id for use in uses}
        attack_count += len(used_attack_ids)
        kills += sum(
            1
            for kill in events.kills
            if kill.killer_account_id == player_account_id
            and not kill.is_suicide
            and kill.attack_id in used_attack_ids
        )
        linked_damage = [
            event
            for event in events.damage
            if event.attacker_account_id == player_account_id
            and event.victim_account_id != player_account_id
            and event.attack_id in used_attack_ids
        ]
        damage += sum(event.damage for event in linked_damage)
        hit_count += len(linked_damage)

    usage_match_count = valid_match_count
    usage_rate = (usage_match_count / valid_match_count) if valid_match_count else None
    placements_used = [placement for placement in usage_matches if placement != 9999]
    average = (sum(placements_used) / len(placements_used)) if placements_used else None
    top10 = ((sum(1 for p in placements_used if p <= 10) / len(placements_used)) if placements_used else None)

    return WeaponMetrics(
        weapon_item_id=weapon_item_id,
        usage_match_count=usage_match_count,
        valid_match_count=valid_match_count,
        partial_match_count=sample_size - valid_match_count,
        sample_size=sample_size,
        usage_rate=usage_rate,
        kills=kills,
        damage=damage,
        average_placement_when_used=average,
        top10_rate_when_used=top10,
        parser_version=PARSER_VERSION,
        metric_definition_version=METRIC_DEFINITION_VERSION,
        attack_count=attack_count,
        hit_count=hit_count,
    )


@dataclass(frozen=True)
class AttachmentMetrics:
    weapon_item_id: str
    attachment_item_id: str
    attachment_usage_match_count: int
    weapon_usage_match_count: int
    attachment_usage_rate: float | None
    average_placement_when_used: float | None
    top10_rate_when_used: float | None
    parser_version: str
    metric_definition_version: str


def attachment_metrics(
    sample: MatchSample,
    player_account_id: str,
    weapon_item_id: str,
    attachment_item_id: str,
) -> AttachmentMetrics:
    matches = sample.unique_matches()
    attachment_usage_placements: list[int] = []
    weapon_usage_match_count = 0

    for match in matches:
        events = match.events
        uses = [
            use
            for use in events.weapon_uses
            if use.player_account_id == player_account_id and use.weapon_item_id == weapon_item_id
        ]
        if not uses:
            continue
        weapon_usage_match_count += 1
        states = reconstruct_attachment_states(events.attachment_transitions)
        used_with_attachment = any(
            states.is_active(
                player_account_id=player_account_id,
                weapon_item_id=weapon_item_id,
                attachment_item_id=attachment_item_id,
                at=use.occurred_at,
            )
            for use in uses
        )
        if used_with_attachment and match.placement is not None:
            attachment_usage_placements.append(match.placement)

    attachment_usage_match_count = len(attachment_usage_placements)
    attachment_usage_rate = (
        attachment_usage_match_count / weapon_usage_match_count if weapon_usage_match_count else None
    )
    average = (
        sum(attachment_usage_placements) / attachment_usage_match_count if attachment_usage_placements else None
    )
    top10 = (
        (sum(1 for p in attachment_usage_placements if p <= 10) / attachment_usage_match_count)
        if attachment_usage_placements
        else None
    )

    return AttachmentMetrics(
        weapon_item_id=weapon_item_id,
        attachment_item_id=attachment_item_id,
        attachment_usage_match_count=attachment_usage_match_count,
        weapon_usage_match_count=weapon_usage_match_count,
        attachment_usage_rate=attachment_usage_rate,
        average_placement_when_used=average,
        top10_rate_when_used=top10,
        parser_version=PARSER_VERSION,
        metric_definition_version=METRIC_DEFINITION_VERSION,
    )
