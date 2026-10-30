"""Build the Home 2D-replay demo from a captured lab replay: trimmed and name-anonymized.

Usage (repo root): python tools/make_home_demo_replay.py [captured.json]
Output: apps/web/public/demo/replay-demo.json (served statically, fetched only when the slide shows).
Every player name and account id is replaced; nothing in the output identifies a real player.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "apps/web/src/v2/lab/fixtures/combat/c1b0c9dc-ea94-4c95-b739-8a5f7b017a96.json"
OUT = ROOT / "apps/web/public/demo/replay-demo.json"
ROUTE_STEP = 20  # seconds between kept route samples (capture has ~10 s)


def _pt(p: dict | None) -> dict | None:
    return None if p is None else {"x": round(p["x"], -1), "y": round(p["y"], -1)}


def build(replay: dict) -> dict:
    me = replay["account_id"]
    players = replay["players"]
    my_team = next(p["team_id"] for p in players if p["account_id"] == me)
    ids: dict[str, str] = {}
    names: dict[str, str] = {}
    mates = others = 0
    # stable order: own player, teammates, then everyone by team
    for p in sorted(players, key=lambda p: (p["account_id"] != me, p["team_id"] != my_team, p["team_id"])):
        aid = p["account_id"]
        ids[aid] = f"demo.{len(ids):03d}"
        if aid == me:
            names[aid] = "YOU"
        elif p["team_id"] == my_team:
            mates += 1
            names[aid] = f"Teammate {mates}"
        else:
            others += 1
            names[aid] = f"Player {others:02d}"

    def thin(route: list[dict]) -> list[dict]:
        kept, last = [], None
        for i, r in enumerate(route):
            if last is None or r["t"] - last >= ROUTE_STEP or i == len(route) - 1:
                kept.append({"t": r["t"], **_pt(r)})
                last = r["t"]
        return kept

    out_players = [
        {
            **p,
            "account_id": ids[p["account_id"]],
            "player_name": names[p["account_id"]],
            "landing": _pt(p.get("landing")),
            "route": thin(p.get("route") or []),
        }
        for p in players
    ]
    events = [
        {
            **e,
            "attacker_account_id": ids.get(e["attacker_account_id"]) if e.get("attacker_account_id") else None,
            "attacker_name": names.get(e["attacker_account_id"]) if e.get("attacker_account_id") else None,
            "victim_account_id": ids.get(e["victim_account_id"]) if e.get("victim_account_id") else None,
            "victim_name": names.get(e["victim_account_id"]) if e.get("victim_account_id") else None,
            "attacker_position": _pt(e.get("attacker_position")),
            "victim_position": _pt(e.get("victim_position")),
        }
        for e in replay["events"]
    ]
    return {
        **replay,
        "match_id": "demo",
        "account_id": ids[me],
        "players": out_players,
        "events": events,
    }


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else SRC
    demo = build(json.loads(src.read_text(encoding="utf-8"))["replay"])
    blob = json.dumps(demo, ensure_ascii=False, separators=(",", ":"))
    # no real identifier may survive
    for p in json.loads(src.read_text(encoding="utf-8"))["replay"]["players"]:
        assert p["player_name"] not in blob and p["account_id"] not in blob, p["player_name"]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(blob, encoding="utf-8")
    print(OUT, len(blob), "bytes")


if __name__ == "__main__":
    main()
