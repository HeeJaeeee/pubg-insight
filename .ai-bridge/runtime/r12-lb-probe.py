"""Round 12 probe (runs inside pubg-insight-api-1): raw leaderboard stats keys + which shards have boards.

One rate-limited call per shard, spaced 8 s so live users keep most of the 10/min budget.
Prints only counts/keys/headers — never the API key.
"""
import json
import os
import time
import urllib.error
import urllib.request

KEY = os.environ["PUBG_API_KEY"]
SEASON_PC = "division.bro.official.pc-2018-43"
SHARDS = [
    "pc-as", "pc-krjp", "pc-kakao", "pc-jp", "pc-sea", "pc-na", "pc-eu", "pc-oc", "pc-ru", "pc-sa",
    "psn-as", "psn-na", "psn-eu", "psn-oc", "xbox-as", "xbox-na", "xbox-eu", "xbox-oc", "xbox-sa",
]


def get(url):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {KEY}", "Accept": "application/vnd.api+json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, dict(r.headers), json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), None


def console_season(platform):
    status, _, doc = get(f"https://api.pubg.com/shards/{platform}/seasons")
    if status != 200:
        return None
    cur = [s["id"] for s in doc["data"] if s["attributes"].get("isCurrentSeason")]
    return cur[0] if cur else None


seasons = {"pc": SEASON_PC}
for i, shard in enumerate(SHARDS):
    plat = shard.split("-")[0]
    if plat not in seasons:
        seasons[plat] = console_season("console" if plat in ("psn", "xbox") else plat) or console_season(plat)
        time.sleep(8)
    season = seasons[plat]
    status, h, doc = get(f"https://api.pubg.com/shards/{shard}/leaderboards/{season}/squad-fpp")
    n = len([x for x in (doc or {}).get("included", []) if x.get("type") == "player"]) if doc else 0
    line = f"{shard:9} season={season} status={status} players={n} remaining={h.get('X-Ratelimit-Remaining') or h.get('X-RateLimit-Remaining')}"
    if doc and n and i == 0:
        stats = next(x for x in doc["included"] if x.get("type") == "player")["attributes"].get("stats", {})
        line += f"\n  stats_keys={sorted(stats)}\n  sample={json.dumps({k: stats[k] for k in sorted(stats)})}"
    print(line, flush=True)
    time.sleep(8)
