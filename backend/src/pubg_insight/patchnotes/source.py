"""Discovery (Steam news) and fetch (official Korean page) of PUBG patch notes (ADR-0005).

Only two hosts are ever contacted, redirects are not followed, and bodies are size-capped. Page
text is untrusted input: it is only parsed, never executed or rendered as HTML.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.parse import urlparse

import httpx

STEAM_NEWS_URL = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/"
PUBG_APP_ID = 578080
NOTE_URL = "https://pubg.com/ko/news/{news_id}"
ALLOWED_HOSTS = frozenset({"api.steampowered.com", "pubg.com"})
MAX_BYTES = 4 * 1024 * 1024
USER_AGENT = "PUBG-Insight-PatchNotes/1.0 (+https://pubginsight.com)"
_TITLE = re.compile(r"^Patch Notes - Update (?P<version>\d+\.\d+)$")
_NEWS_ID = re.compile(r"pubg\.com/(?:[a-z]{2}/)?news/(?P<id>\d{1,12})")


class PatchNoteSourceError(RuntimeError):
    pass


@dataclass(frozen=True)
class DiscoveredNote:
    news_id: str
    version: str
    published_on: datetime

    @property
    def source_url(self) -> str:
        return NOTE_URL.format(news_id=self.news_id)


def make_client(transport: httpx.BaseTransport | None = None) -> httpx.Client:
    return httpx.Client(
        follow_redirects=False,
        timeout=httpx.Timeout(20.0, connect=5.0),
        headers={"User-Agent": USER_AGENT},
        transport=transport,
    )


def _get(client: httpx.Client, url: str, params: dict[str, str | int] | None = None) -> bytes:
    if urlparse(url).hostname not in ALLOWED_HOSTS:
        raise PatchNoteSourceError(f"host not allowed: {url}")
    response = client.get(url, params=params)
    if response.status_code != 200:
        raise PatchNoteSourceError(f"{url} answered {response.status_code}")
    if len(response.content) > MAX_BYTES:
        raise PatchNoteSourceError(f"{url} body exceeds {MAX_BYTES} bytes")
    return response.content


def discover(client: httpx.Client, count: int = 100) -> list[DiscoveredNote]:
    """Patch-note posts from the official Steam announcements feed, newest first."""
    params: dict[str, str | int] = {"appid": PUBG_APP_ID, "count": count, "maxlength": 0, "format": "json", "feeds": "steam_community_announcements"}
    try:
        payload = json.loads(_get(client, STEAM_NEWS_URL, params))
    except ValueError as exc:
        raise PatchNoteSourceError("Steam news is not JSON") from exc
    if not isinstance(payload, dict):
        raise PatchNoteSourceError("Steam news is not an object")
    found: list[DiscoveredNote] = []
    for item in payload.get("appnews", {}).get("newsitems", []):
        title = _TITLE.match(str(item.get("title", "")).strip())
        news_id = _NEWS_ID.search(str(item.get("contents", "")))
        if not title or not news_id or not isinstance(item.get("date"), int):
            continue
        found.append(
            DiscoveredNote(
                news_id=news_id["id"],
                version=title["version"],
                published_on=datetime.fromtimestamp(item["date"], UTC),
            )
        )
    return found


def fetch_note(client: httpx.Client, news_id: str) -> str:
    if not news_id.isdigit():
        raise PatchNoteSourceError(f"bad news id: {news_id!r}")
    return _get(client, NOTE_URL.format(news_id=news_id)).decode("utf-8", errors="replace")
