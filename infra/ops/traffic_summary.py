#!/usr/bin/env python3
"""Request summary of pubginsight.com from the shared Apache access log (stdlib only, runs on the OCI host).

Prints one JSON document (spec: docs/superpowers/specs/2026-11-11-admin-traffic-summary-design.md).
Client addresses are used only to count distinct visitors; paths are normalized by allow-list so no
nickname, match id or address appears in the output.
"""
from __future__ import annotations

import argparse
import gzip
import ipaddress
import json
import re
import sys
import time
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterable, Iterator
from urllib.parse import urlsplit

LOG_NAME = "other_vhosts_access.log"
SITE_HOSTS = frozenset({"pubginsight.com", "www.pubginsight.com"})
SELF_NETWORKS = tuple(
    ipaddress.ip_network(n) for n in ("127.0.0.0/8", "::1/128", "158.179.173.213/32", "172.16.0.0/12")
)
# Real client addresses are logged from the DNS-only switch on; before it the field held Cloudflare edge addresses.
VISITORS_CUTOVER = int(datetime(2026, 11, 11, 23, 45, tzinfo=timezone(timedelta(hours=9))).timestamp())
WINDOWS = {"24h": 86_400, "7d": 7 * 86_400}
STATIC_PREFIXES = ("/_next/", "/assets/", "/fonts/", "/demo/", "/favicon.ico")
LOCALES = frozenset({"en", "ko"})
BOT_TOKENS = ("bot", "crawler", "spider", "slurp", "curl", "python-requests", "wget", "headless", "go-http-client")
# Static words of the web routes (apps/web/src/app) and API routes (backend/src/pubg_insight/api), plus platforms.
NORMALIZE_WORDS = frozenset("""
account admin ban-notice compare health home lab leaderboard leaderboards login maintenance maintenance-login maps
match matches notices og patch-notes player players privacy pubg reset-password set-password signup terms users
verified verify weapons welcome api v1 auth account-data approve archive attachments combat comparisons favorites
history limit mastery me preferences pubg-usage rank-history ranking refresh replay seasons current lifetime ranked
news traffic ready live jwks get-session steam kakao psn xbox stadia
""".split())

_LINE = re.compile(
    r'^(?P<host>[^\s:]+):\d+ (?P<client>\S+) \S+ \S+ \[(?P<time>[^\]]+)\] "\S+ (?P<target>\S+)[^"]*" '
    r'(?P<status>\d{3}) (?P<size>\d+|-) "(?P<ref>[^"]*)" "(?P<ua>[^"]*)"'
)


@dataclass(frozen=True, slots=True)
class LogEntry:
    ts: int
    client: str
    path: str
    status: int
    size: int
    referrer_host: str
    bot: bool
    static: bool


def normalize_path(raw: str) -> str:
    segments = [s for s in raw.split("?", 1)[0].split("/") if s]
    if segments and segments[0] in LOCALES:
        segments = segments[1:]
    return "/" + "/".join(s if s in NORMALIZE_WORDS else ":id" for s in segments)


def parse_line(line: str) -> LogEntry | None:
    """A countable entry for the site, or None (malformed, other vhost, or the host's own traffic)."""
    m = _LINE.match(line)
    if not m or m["host"] not in SITE_HOSTS:
        return None
    try:
        address = ipaddress.ip_address(m["client"])
        ts = int(datetime.strptime(m["time"], "%d/%b/%Y:%H:%M:%S %z").timestamp())
    except ValueError:
        return None
    if any(address in net for net in SELF_NETWORKS if net.version == address.version):
        return None
    try:
        referrer = (urlsplit(m["ref"]).hostname or "") if m["ref"] != "-" else ""
    except ValueError:  # e.g. "http://[x": a hostile Referer must not break every later run
        referrer = ""
    if referrer in SITE_HOSTS:
        referrer = ""
    ua = m["ua"].lower()
    target = m["target"]
    return LogEntry(
        ts=ts,
        client=m["client"],
        path=normalize_path(target),
        status=int(m["status"]),
        size=0 if m["size"] == "-" else int(m["size"]),
        referrer_host=referrer,
        bot=any(t in ua for t in BOT_TOKENS),
        static=target.startswith(STATIC_PREFIXES),
    )


def _top(counter: Counter, key: str) -> list[dict]:
    return [{key: k, "count": n} for k, n in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))[:10]]


def _window(entries: list[LogEntry]) -> dict:
    covered = min((e.ts for e in entries), default=0)
    visitors_since = max(covered, VISITORS_CUTOVER)
    status = {"2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0}
    for e in entries:
        bucket = f"{e.status // 100}xx"
        if bucket in status:
            status[bucket] += 1
    bots = sum(e.bot for e in entries)
    return {
        "covered_since": covered,
        "visitors_since": visitors_since,
        "requests": len(entries),
        "visitors": len({e.client for e in entries if e.ts >= visitors_since}),
        "bytes": sum(e.size for e in entries),
        "status": status,
        "bots": bots,
        "humans": len(entries) - bots,
        "top_paths": _top(Counter(e.path for e in entries if not e.static), "path"),
        "top_referrers": _top(Counter(e.referrer_host for e in entries if e.referrer_host), "host"),
    }


def summarize(lines: Iterable[str], now: int) -> dict:
    oldest = now - max(WINDOWS.values())
    entries = [e for e in map(parse_line, lines) if e is not None and oldest <= e.ts <= now]
    return {
        "generated_at": now,
        "windows": {
            name: _window([e for e in entries if e.ts >= now - span]) for name, span in WINDOWS.items()
        },
    }


def iter_log_lines(log_dir: Path, now: float | None = None) -> Iterator[str]:
    now = time.time() if now is None else now
    paths = [log_dir / LOG_NAME, log_dir / f"{LOG_NAME}.1", *sorted(log_dir.glob(f"{LOG_NAME}.*.gz"))]
    for path in paths:
        opener = gzip.open if path.suffix == ".gz" else open
        try:
            # a rotated file last written before the window (plus a day of slack) holds only older lines
            if path.suffix == ".gz" and path.stat().st_mtime < now - max(WINDOWS.values()) - 86_400:
                continue
            with opener(path, "rt", encoding="utf-8", errors="replace") as handle:
                yield from handle
        except (OSError, EOFError):
            continue  # missing, unreadable or truncated: the rest of the window still counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--log-dir", type=Path, default=Path("/var/log/apache2"))
    args = parser.parse_args(argv)
    now = int(time.time())
    json.dump(summarize(iter_log_lines(args.log_dir, now), now), sys.stdout)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
