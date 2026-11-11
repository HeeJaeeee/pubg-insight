from __future__ import annotations

import ast
import importlib.util
import gzip
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODULE = ROOT / "infra" / "ops" / "traffic_summary.py"
FIXTURE = ROOT / "tests" / "fixtures" / "apache_vhost_access.txt"
KST = timezone(timedelta(hours=9))
NOW = int(datetime(2026, 11, 12, 12, 0, 0, tzinfo=KST).timestamp())
CUTOVER = int(datetime(2026, 11, 11, 23, 45, 0, tzinfo=KST).timestamp())
NICKNAMES = ["SecretNick", "Other.Nick", "ApiNick", "홍길동", "%ED%99%8D"]


def _load():
    spec = importlib.util.spec_from_file_location("traffic_summary", MODULE)
    assert spec and spec.loader, "infra/ops/traffic_summary.py must exist"
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def _summary(lines=None):
    ts = _load()
    return ts.summarize(lines if lines is not None else FIXTURE.read_text(encoding="utf-8").splitlines(), NOW)


def _line(when: str, client: str = "203.0.113.200", path: str = "/", status: int = 200) -> str:
    return f'pubginsight.com:443 {client} - - [{when}] "GET {path} HTTP/1.1" {status} 100 "-" "Mozilla/5.0"'


def test_no_nickname_survives() -> None:
    dumped = json.dumps(_summary(), ensure_ascii=False)
    for nick in NICKNAMES:
        assert nick not in dumped


def test_paths_normalized() -> None:
    ts = _load()
    assert ts.normalize_path("/en/players/steam/Nick/matches/abc") == "/players/steam/:id/matches/:id"
    assert ts.normalize_path("/api/v1/players/steam/Nick/seasons/current") == "/api/v1/players/steam/:id/seasons/current"
    assert ts.normalize_path("/players/steam/Other.Nick?x=1") == "/players/steam/:id"
    assert ts.normalize_path("/api/og/parts") == "/api/og/:id"
    assert ts.normalize_path("/en") == "/"


def test_fixture_window_figures() -> None:
    w = _summary()["windows"]["24h"]
    assert w["requests"] == 8
    assert w["bytes"] == 8900
    assert w["status"] == {"2xx": 6, "3xx": 1, "4xx": 1, "5xx": 0}
    assert (w["bots"], w["humans"]) == (1, 7)
    assert w["visitors"] == 5


def test_self_traffic_dropped_and_other_vhosts_ignored() -> None:
    dumped = json.dumps(_summary())
    assert "health" not in dumped
    assert _summary()["windows"]["24h"]["requests"] == 8  # 127.*, 158.179.173.213, 172.18.*, vanillatalk excluded


def test_internal_referrer_excluded() -> None:
    hosts = [r["host"] for r in _summary()["windows"]["24h"]["top_referrers"]]
    assert hosts == ["www.google.com"]


def test_static_assets_count_but_not_in_top_paths() -> None:
    w = _summary()["windows"]["24h"]
    assert all(not p["path"].startswith("/_next") for p in w["top_paths"])
    assert w["bytes"] >= 5000
    assert w["top_paths"][0] == {"path": "/", "count": 2}
    assert w["top_paths"][1] == {"path": "/players/steam/:id", "count": 2}


def test_both_windows_same_shape() -> None:
    windows = _summary()["windows"]
    assert set(windows["24h"]) == set(windows["7d"])
    assert windows["7d"]["requests"] == 9  # adds the 08 Nov line; the 01 Nov line is outside


def test_window_edges_respect_offset() -> None:
    inside = _line("11/Nov/2026:12:00:00 +0900")
    same_instant_utc = _line("11/Nov/2026:03:00:00 +0000", client="203.0.113.201")
    outside = _line("11/Nov/2026:11:59:59 +0900", client="203.0.113.202")
    w = _summary([inside, same_instant_utc, outside])["windows"]["24h"]
    assert w["requests"] == 2


def test_visitors_only_after_cutover() -> None:
    before = _line("11/Nov/2026:23:44:59 +0900", client="104.21.9.9")
    after = _line("11/Nov/2026:23:45:00 +0900", client="203.0.113.77")
    w = _summary([before, after])["windows"]["24h"]
    assert w["requests"] == 2
    assert w["visitors"] == 1
    assert w["visitors_since"] == CUTOVER
    assert w["covered_since"] == CUTOVER - 1


def test_malformed_and_missing_inputs_yield_zeros(tmp_path, capsys) -> None:
    ts = _load()
    assert ts.parse_line("this is not a log line") is None
    empty = ts.summarize([], NOW)
    assert empty["generated_at"] == NOW
    assert empty["windows"]["24h"]["requests"] == 0 and empty["windows"]["7d"]["visitors"] == 0
    assert ts.main(["--log-dir", str(tmp_path / "missing")]) == 0
    assert json.loads(capsys.readouterr().out)["windows"]["24h"]["requests"] == 0


def test_truncated_gzip_is_skipped(tmp_path) -> None:
    ts = _load()
    (tmp_path / "other_vhosts_access.log").write_text(_line("12/Nov/2026:11:00:00 +0900") + "\n", encoding="utf-8")
    (tmp_path / "other_vhosts_access.log.2.gz").write_bytes(b"\x1f\x8b\x08\x00broken")
    lines = list(ts.iter_log_lines(tmp_path))
    assert len(lines) == 1


def test_stdlib_only() -> None:
    tree = ast.parse(MODULE.read_text(encoding="utf-8"))
    names = {a.name.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
    names |= {n.module.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module}
    assert names <= set(sys.stdlib_module_names)


def _line_ref(referrer: str) -> str:
    return f'pubginsight.com:443 203.0.113.210 - - [12/Nov/2026:11:00:00 +0900] "GET / HTTP/1.1" 200 100 "{referrer}" "Mozilla/5.0"'


def test_hostile_referrer_does_not_break_the_run() -> None:
    w = _summary([_line_ref("http://[x"), _line_ref("https://nick:pw@evil.example:8443/a"), _line_ref("https://pubginsight.com:443/x")])["windows"]["24h"]
    assert w["requests"] == 3
    assert w["top_referrers"] == [{"host": "evil.example", "count": 1}]


def test_entries_are_slotted_and_old_lines_are_not_kept() -> None:
    ts = _load()
    entry = ts.parse_line(_line_ref("-"))
    assert entry is not None and not hasattr(entry, "__dict__")
    old = _line("01/Nov/2026:12:00:00 +0900")
    assert _summary([old])["windows"]["7d"]["requests"] == 0


def test_gz_files_older_than_the_window_are_not_read(tmp_path) -> None:
    ts = _load()
    stale = tmp_path / "other_vhosts_access.log.9.gz"
    with gzip.open(stale, "wt", encoding="utf-8") as fh:
        fh.write(_line("01/Nov/2026:12:00:00 +0900") + "\n")
    fresh = tmp_path / "other_vhosts_access.log.2.gz"
    with gzip.open(fresh, "wt", encoding="utf-8") as fh:
        fh.write(_line("11/Nov/2026:12:00:00 +0900") + "\n")
    two_weeks_ago = NOW - 14 * 86_400
    os.utime(stale, (two_weeks_ago, two_weeks_ago))
    os.utime(fresh, (NOW, NOW))
    assert len(list(ts.iter_log_lines(tmp_path, now=NOW))) == 1
