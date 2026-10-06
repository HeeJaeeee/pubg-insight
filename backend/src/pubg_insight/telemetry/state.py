from __future__ import annotations

from pubg_insight.telemetry.events import AttachmentTransition


class AttachmentStates:
    def __init__(self, transitions: tuple[AttachmentTransition, ...]) -> None:
        self._transitions = sorted(
            transitions,
            key=lambda transition: (transition.occurred_at,),
        )

    def is_active(
        self,
        player_account_id: str,
        weapon_item_id: str,
        attachment_item_id: str,
        at: str,
    ) -> bool:
        active = False
        found = False
        for transition in self._transitions:
            if (
                transition.player_account_id != player_account_id
                or transition.weapon_item_id != weapon_item_id
                or transition.attachment_item_id != attachment_item_id
            ):
                continue
            if transition.occurred_at <= at:
                active = transition.attached
                found = True
        return found and active


def reconstruct_attachment_states(
    transitions: tuple[AttachmentTransition, ...] | list[AttachmentTransition],
) -> AttachmentStates:
    return AttachmentStates(tuple(transitions))
