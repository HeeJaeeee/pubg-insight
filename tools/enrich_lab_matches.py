"""Fill a v2 lab fixture's recent-match headers from the public PUBG match endpoint (no key).

Lab fixtures were captured from production before the Match API fields shipped, so map, mode,
matchType and the player's official stats were null. This applies normalize_match_document —
the same code the backend uses — and writes the RecentMatchSummary fields it would serve.

Usage: uv run --project backend python tools/enrich_lab_matches.py <platform> <fixture.json>
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.errors import PubgError
from pubg_insight.pubg.normalizer import normalize_match_document


def main() -> None:
    platform, path = sys.argv[1], Path(sys.argv[2])
    fixture = json.loads(path.read_text(encoding="utf-8"))
    account_id = fixture["player"]["account_id"]
    client = PubgClient(PubgClientConfig(api_key=None))
    filled = 0
    for m in fixture["matches"]["matches"]:
        try:
            snap = normalize_match_document(client.get_match(platform, m["match_id"]), platform=platform)
        except PubgError as exc:
            print(f"skip {m['match_id']}: {type(exc).__name__}")
            continue
        me = next((p for p in snap.participants if p.account_id == account_id), None)
        m.update(
            map_name=snap.map_name,
            game_mode=snap.game_mode,
            match_type=snap.match_type,
            duration_seconds=snap.duration_seconds,
            ended_at=m.get("ended_at") or snap.created_at,
        )
        if me is not None:
            m.update(
                placement=me.placement,
                kills=me.kills,
                damage_dealt=round(me.damage_dealt, 2) if me.damage_dealt is not None else None,
                assists=me.assists,
                dbnos=me.dbnos,
                headshot_kills=me.headshot_kills,
                time_survived=me.time_survived,
            )
        filled += 1
        time.sleep(0.2)
    fixture["matches_enriched_from"] = "PUBG API /matches (public), normalize_match_document"
    path.write_text(json.dumps(fixture, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"enriched {filled}/{len(fixture['matches']['matches'])} matches in {path.name}")


if __name__ == "__main__":
    main()
