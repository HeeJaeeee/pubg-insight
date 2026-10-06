#!/usr/bin/env python3
"""Aggregate pubginsight.com traffic from Apache vhost_combined logs (aggregates only, no IPs out).

Excluded: bots/crawlers, scripted clients, headless browsers (our own acceptance checks),
the operator's own IP (SSH_CLIENT) and the server itself.
"""
import collections, datetime as dt, glob, gzip, hashlib, json, os, re, sys

OPERATOR = (os.environ.get("OP_IP") or "").strip()
SELF = {"158.179.173.213", "127.0.0.1", "::1"}
LINE = re.compile(r'^(?P<vhost>\S+) (?P<ip>\S+) \S+ \S+ \[(?P<t>[^\]]+)\] "(?P<m>\S+) (?P<path>\S+) [^"]*" (?P<s>\d{3}) \S+ "[^"]*" "(?P<ua>[^"]*)"')
BOT = re.compile(r"bot|spider|crawl|slurp|curl|wget|python|httpx|go-http|java/|okhttp|headless|playwright|lighthouse|scan|monitor|uptime|facebookexternal|preview|axios|node-fetch|libwww|zgrab|masscan|nmap|censys|expanse|feed", re.I)
PLAYER_API = re.compile(r"^/api/v1/players/(steam|kakao|psn|xbox|stadia|console)/([^/?]+)")
PLAYER_PAGE = re.compile(r"^/(?:v2/)?players/(steam|kakao|psn|xbox)/([^/?]+)")

def lines():
    for f in sorted(glob.glob("/var/log/apache2/other_vhosts_access.log*")):
        op = gzip.open if f.endswith(".gz") else open
        with op(f, "rt", errors="replace") as fh:
            yield from fh

minute_players = collections.defaultdict(set)      # minute -> {player}
minute_visitors = collections.defaultdict(set)     # minute -> {visitor}
day_visitors = collections.defaultdict(set)
day_players = collections.defaultdict(set)
day_pageviews = collections.Counter()
day_api429 = collections.Counter()
day_api = collections.Counter()
hour_players = collections.defaultdict(set)
first = last = None
for raw in lines():
    m = LINE.match(raw)
    if not m or not m["vhost"].startswith("pubginsight.com:443"):
        continue
    ip, ua, path, status = m["ip"], m["ua"], m["path"], int(m["s"])
    if ip in SELF or ip == OPERATOR or BOT.search(ua) or not ua or ua == "-":
        continue
    t = dt.datetime.strptime(m["t"], "%d/%b/%Y:%H:%M:%S %z")
    first = t if first is None or t < first else first
    last = t if last is None or t > last else last
    day = t.strftime("%Y-%m-%d")
    minute = t.strftime("%Y-%m-%d %H:%M")
    visitor = hashlib.sha256((ip + "|" + ua).encode()).hexdigest()[:12]
    pa = PLAYER_API.match(path)
    if pa:
        player = (pa[1] + "/" + pa[2].lower())
        minute_players[minute].add(player)
        hour_players[t.strftime("%Y-%m-%d %H")].add(player)
        day_players[day].add(player)
        day_api[day] += 1
        if status == 429:
            day_api429[day] += 1
    if path.startswith("/api/v1/"):
        minute_visitors[minute].add(visitor)
    if m["m"] == "GET" and status == 200 and not path.startswith(("/api/", "/_next/", "/assets/", "/fonts/", "/health/", "/_fallback/")) and "." not in path.rsplit("/", 1)[-1]:
        day_visitors[day].add(visitor)
        day_pageviews[day] += 1
        minute_visitors[minute].add(visitor)

active = [len(v) for v in minute_players.values()]
active.sort()
def pct(p):
    return active[min(len(active) - 1, int(p * len(active)))] if active else 0
peak_minute = max(minute_players.items(), key=lambda kv: len(kv[1]), default=(None, set()))
peak_hour = max(hour_players.items(), key=lambda kv: len(kv[1]), default=(None, set()))
out = {
    "window": [first.isoformat() if first else None, last.isoformat() if last else None],
    "days": [
        {"day": d, "visitors": len(day_visitors[d]), "pageviews": day_pageviews[d], "distinct_players_looked_up": len(day_players[d]),
         "player_api_requests": day_api[d], "player_api_429": day_api429[d]}
        for d in sorted(set(day_visitors) | set(day_players))
    ],
    "minutes_with_player_activity": len(active),
    "players_per_active_minute": {"median": pct(0.5), "p90": pct(0.9), "p99": pct(0.99), "max": active[-1] if active else 0},
    "peak_minute": {"minute": peak_minute[0], "distinct_players": len(peak_minute[1])},
    "peak_hour": {"hour": peak_hour[0], "distinct_players": len(peak_hour[1])},
    "visitors_per_active_minute_max": max((len(v) for v in minute_visitors.values()), default=0),
    "total_distinct_visitors": len(set().union(*day_visitors.values())) if day_visitors else 0,
    "total_distinct_players": len(set().union(*day_players.values())) if day_players else 0,
}
json.dump(out, sys.stdout, indent=1)
