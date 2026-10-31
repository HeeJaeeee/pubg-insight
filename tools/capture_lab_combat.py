"""Capture REAL combat-map / 2D-replay payloads for the v2 lab from public PUBG data.

The PUBG match endpoint and the telemetry CDN need no API key, so this runs the production
parser (telemetry/combat.py) and read models (services/combat.py) over real telemetry and writes
MatchCombatResponse / MatchReplayResponse JSON exactly as the API would serve them.

Usage (from repo root):
    uv run --project backend python tools/capture_lab_combat.py <platform> <fixture.json> [max_matches]
Output: apps/web/src/v2/lab/fixtures/combat/<match_id>.json  {"combat": …, "replay": …}
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace

from pubg_insight.api.contract import MatchCombatResponse, MatchReplayResponse
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.normalizer import normalize_match_bundle
from pubg_insight.services import combat as read_models

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "apps" / "web" / "src" / "v2" / "lab" / "fixtures" / "combat"


def _row(match_id: str, e) -> SimpleNamespace:
    return SimpleNamespace(match_id=match_id, **e.__dict__)


def main() -> None:
    platform, fixture_path = sys.argv[1], Path(sys.argv[2])
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 3
    fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
    account_id = fixture["player"]["account_id"]
    match_ids = [m["match_id"] for m in fixture["matches"]["matches"]][:limit]
    OUT.mkdir(parents=True, exist_ok=True)
    client = PubgClient(PubgClientConfig(api_key=None))
    for match_id in match_ids:
        doc = client.get_match(platform, match_id)
        bundle = normalize_match_bundle(doc, [], platform=platform)
        telemetry = client.get_telemetry(bundle.match.telemetry_url)
        bundle = normalize_match_bundle(doc, telemetry, platform=platform)
        parsed = bundle.combat
        assert parsed is not None
        participants = bundle.match.participants
        me = next((p for p in participants if p.account_id == account_id), None)
        team = sorted(p.account_id for p in participants if me and me.team_id is not None and p.team_id == me.team_id)
        events = [_row(match_id, e) for e in parsed.events]
        tracks = [
            SimpleNamespace(account_id=t.account_id, landing_x=t.landing_x, landing_y=t.landing_y, route=[list(p) for p in t.route])
            for t in parsed.tracks
        ]
        by_account = {t.account_id: t for t in tracks}
        deaths: dict[str, list[float]] = {}
        for e in events:
            if e.kind == "kill" and e.elapsed_seconds is not None:
                deaths.setdefault(e.victim_account_id, []).append(e.elapsed_seconds)
        dealt = sum(d.damage for d in bundle.events.damage if me and d.attacker_account_id == me.account_id and d.victim_account_id != me.account_id)
        taken = sum(d.damage for d in bundle.events.damage if me and d.victim_account_id == me.account_id)
        combat = MatchCombatResponse(
            platform=platform,
            match_id=match_id,
            state="ready",
            map_name=bundle.match.map_name,
            account_id=me.account_id if me else None,
            team_account_ids=team,
            events=[read_models.event_summary(e) for e in events],
            tracks=read_models.track_summaries(tracks, set(team)),
            damage_dealt=round(dealt, 1) if me else None,
            damage_taken=round(taken, 1) if me else None,
        )
        replay = MatchReplayResponse(
            platform=platform,
            match_id=match_id,
            state="ready",
            map_name=bundle.match.map_name,
            duration_seconds=bundle.match.duration_seconds,
            account_id=me.account_id if me else None,
            players=[read_models.replay_player(p, by_account.get(p.account_id), deaths.get(p.account_id, [])) for p in participants],
            events=[read_models.event_summary(e) for e in events],
            zones=[read_models.zone_sample([z.t, z.blue_x, z.blue_y, z.blue_r, z.white_x, z.white_y, z.white_r]) for z in parsed.zones],
        )
        out = {
            "source": "PUBG API /matches + telemetry CDN (public, no key)",
            "match_type": bundle.match.match_type,
            "game_mode": bundle.match.game_mode,
            "combat": combat.model_dump(mode="json"),
            "replay": replay.model_dump(mode="json"),
        }
        path = OUT / f"{match_id}.json"
        path.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
        print(f"{match_id} {bundle.match.map_name} {bundle.match.match_type} events={len(events)} tracks={len(tracks)} zones={len(parsed.zones)} -> {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
