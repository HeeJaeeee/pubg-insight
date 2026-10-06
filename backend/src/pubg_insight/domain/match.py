from __future__ import annotations

from dataclasses import dataclass

from pubg_insight.telemetry.events import NormalizedEvents


@dataclass(frozen=True)
class SelectedMatch:
    match_id: str
    ended_at: str
    placement: int | None
    events: NormalizedEvents


@dataclass(frozen=True)
class MatchSample:
    matches: tuple[SelectedMatch, ...] | list[SelectedMatch]

    def unique_matches(self) -> tuple[SelectedMatch, ...]:
        seen: set[str] = set()
        unique: list[SelectedMatch] = []
        for match in self.matches:
            if match.match_id in seen:
                continue
            seen.add(match.match_id)
            unique.append(match)
        return tuple(unique)
