"""Capture trimmed official Korean patch-note HTML for backend tests.

Only the weapon ("건 플레이") region is kept (or the first sections when a note has none), so the
repository never holds a full copy of KRAFTON's text.

Usage (repo root): python tools/capture_patch_note_fixtures.py 11057 10885 11136
Output: backend/tests/support/patchnotes/<news_id>.html
"""
from __future__ import annotations

import re
import sys
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "backend" / "tests" / "support" / "patchnotes"
HEADING = re.compile(r"<h([1-4])[^>]*>(.*?)</h\1>", re.S)


def text(fragment: str) -> str:
    return re.sub(r"\s+", "", re.sub(r"<[^>]+>", "", fragment))


def trim(html: str) -> str:
    title = re.search(r"<title>(.*?)</title>", html, re.S)
    heads = [(m.start(), m.group(1), text(m.group(2))) for m in HEADING.finditer(html)]
    start = next((pos for pos, _, t in heads if "건플레이" in t), None)
    if start is None:
        first = next(pos for pos, level, _ in heads if level == "2")
        body = html[first:first + 12000]
    else:
        end_words = ("월드", "맵서비스", "플레이그라운즈", "아케이드", "UX", "버그수정", "스킨", "커스텀", "랭크", "게임플레이", "성능", "오디오", "상점")
        end = next((pos for pos, level, t in heads if pos > start and level in "12" and any(w in t for w in end_words)), len(html))
        body = html[start:end]
    body = re.sub(r"<(script|style)[\s\S]*?</\1>", "", body)
    body = body[: body.rfind(">") + 1]  # never cut a tag in half
    return f"<html><head><title>{title.group(1) if title else ''}</title></head><body>\n{body}\n</body></html>\n"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for news_id in sys.argv[1:]:
        req = urllib.request.Request(f"https://pubg.com/ko/news/{news_id}", headers={"User-Agent": "pubg-insight-fixtures/1.0"})
        html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
        path = OUT / f"{news_id}.html"
        path.write_text(trim(html), encoding="utf-8")
        print(path, path.stat().st_size)


if __name__ == "__main__":
    main()
