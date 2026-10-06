"""Per-mode recent matches over stored history (round 8).

- discovery merges into history and never forgets matches that left PUBG's 14-day list
- the newest window gets full ingestion, older never-stored ids get header-only jobs
- header-only ingestion reads the match document once and never downloads telemetry
- /matches?match_type&game_mode serves up to 32 of that mode from stored history
"""

from __future__ import annotations

from typing import Any

import pytest

from pubg_insight.domain.ingestion import (
    HEADER_ONLY_STATUS,
    MATCH_STATS_VERSION,
    RECENT_MATCH_WINDOW,
    MatchSnapshot,
    ParticipantSnapshot,
)
from pubg_insight.pubg.errors import PubgValidationError
from pubg_insight.pubg.ingestion import IngestionService, schedule_match_ingestion
from tests.test_product_service import ProductTestHarness

ME = "account.0000000000000001"


@pytest.fixture
def harness():
    h = ProductTestHarness()
    yield h
    h.close()


def header(match_id: str, match_type: str | None, game_mode: str, placement: int = 10) -> MatchSnapshot:
    return MatchSnapshot(
        platform="steam",
        match_id=match_id,
        created_at="2026-09-20T00:00:00Z",
        participants=(ParticipantSnapshot(account_id=ME, player_name="WiskyNINJA", placement=placement, kills=2),),
        telemetry_url="https://telemetry-cdn.pubg.com/x.json",
        map_name="Baltic_Main",
        game_mode=game_mode,
        duration_seconds=1800,
        stats_version=MATCH_STATS_VERSION,
        match_type=match_type,
    )


class TestHistoryMerge:
    def test_merge_keeps_matches_that_left_the_upstream_list(self, harness: ProductTestHarness) -> None:
        harness.persist_player("steam", "WiskyNINJA", match_ids=("m-2", "m-1"))
        merged = harness.repository.merge_player_match_refs("steam", ME, ("m-4", "m-3", "m-2"))
        assert merged == ("m-4", "m-3", "m-2", "m-1")
        assert harness.repository.load_player_match_refs("steam", ME) == ("m-4", "m-3", "m-2", "m-1")

    def test_merge_is_idempotent(self, harness: ProductTestHarness) -> None:
        harness.persist_player("steam", "WiskyNINJA", match_ids=("m-2", "m-1"))
        harness.repository.merge_player_match_refs("steam", ME, ("m-2", "m-1"))
        assert harness.repository.merge_player_match_refs("steam", ME, ("m-2", "m-1")) == ("m-2", "m-1")


class TestScheduling:
    def test_window_is_full_and_only_unknown_history_gets_header_jobs(self) -> None:
        ids = tuple(f"m-{i:03d}" for i in range(50))
        stored = {"m-040", "m-041"}
        full: list[str] = []
        head: list[str] = []
        counts = schedule_match_ingestion(
            ids,
            enqueue_full=full.append,
            enqueue_header=head.append,
            unknown_ids=lambda xs: [x for x in xs if x not in stored],
        )
        assert full == list(ids[:RECENT_MATCH_WINDOW])
        assert head == [m for m in ids[RECENT_MATCH_WINDOW:] if m not in stored]
        assert counts == (RECENT_MATCH_WINDOW, 50 - RECENT_MATCH_WINDOW - 2)

    def test_resolve_player_enqueues_header_jobs_for_older_ids(self, harness: ProductTestHarness) -> None:
        doc = harness.client._player_doc
        doc["data"][0]["relationships"]["matches"]["data"] = [{"type": "match", "id": f"m-{i:03d}"} for i in range(45)]
        harness.service.resolve_player("steam", "WiskyNINJA")
        assert harness.enqueued_match_count == RECENT_MATCH_WINDOW
        header_calls = harness.mock_ingestion_service.enqueue_match_header_job.call_args_list
        assert [c.args[1] for c in header_calls] == [f"m-{i:03d}" for i in range(RECENT_MATCH_WINDOW, 45)]
        # every discovered id is stored as history
        assert len(harness.repository.load_player_match_refs("steam", doc["data"][0]["id"])) == 45


class _CountingClient:
    def __init__(self, doc: dict[str, Any]) -> None:
        self.doc = doc
        self.match_calls = 0
        self.telemetry_calls = 0

    def get_match(self, platform: str, match_id: str) -> dict[str, Any]:
        self.match_calls += 1
        return self.doc

    def get_telemetry(self, url: str) -> list[dict[str, Any]]:
        self.telemetry_calls += 1
        raise AssertionError("header-only ingestion must not download telemetry")


class TestHeaderOnlyIngestion:
    def _doc(self) -> dict[str, Any]:
        import json

        from tests.test_product_service import FIXTURES

        return json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))

    def test_header_once_then_never_refetched(self, harness: ProductTestHarness) -> None:
        doc = self._doc()
        match_id = doc["data"]["id"]
        client = _CountingClient(doc)
        service = IngestionService(client=client, repository=harness.repository)  # type: ignore[arg-type]
        assert service.ingest_match_header("steam", match_id) is True
        assert harness.repository.match_ingestion_state(match_id)[0] == HEADER_ONLY_STATUS
        assert service.ingest_match_header("steam", match_id) is False
        assert (client.match_calls, client.telemetry_calls) == (1, 0)

    def test_header_never_downgrades_a_complete_match(self, harness: ProductTestHarness) -> None:
        from tests.test_product_service import fixture_match_bundle

        bundle = fixture_match_bundle()
        harness.persist_bundle(bundle)
        client = _CountingClient(self._doc())
        service = IngestionService(client=client, repository=harness.repository)  # type: ignore[arg-type]
        assert service.ingest_match_header("steam", bundle.match.match_id) is False
        assert client.match_calls == 0
        assert harness.repository.persist_match_header(bundle.match) is False
        assert harness.repository.match_ingestion_state(bundle.match.match_id)[0] == "complete"


class TestPerModeRecentMatches:
    def _history(self, harness: ProductTestHarness) -> tuple[str, ...]:
        # 80 matches newest first: every 4th is normal squad, the rest ranked squad-fpp;
        # the last 5 are still uncollected (no stored row)
        ids = tuple(f"m-{i:03d}" for i in range(80))
        harness.persist_player("steam", "WiskyNINJA", match_ids=ids)
        for i, m in enumerate(ids[:75]):
            snap = header(m, "official", "squad") if i % 4 == 0 else header(m, "competitive", "squad-fpp")
            harness.repository.persist_match_header(snap)
        harness.session.commit()
        return ids

    def test_filtered_list_reaches_past_the_newest_window(self, harness: ProductTestHarness) -> None:
        ids = self._history(harness)
        res = harness.service.recent_matches("steam", "WiskyNINJA", "official", "squad")
        expected = [m for i, m in enumerate(ids[:75]) if i % 4 == 0]
        assert [m.match_id for m in res.matches] == expected  # 19 matches, 11 of them beyond the newest 32
        assert all(m.match_type == "official" and m.game_mode == "squad" for m in res.matches)
        assert all(m.state == "ready" for m in res.matches)
        assert (res.match_type, res.game_mode) == ("official", "squad")
        assert res.stored_match_count == 80
        assert res.unresolved_match_count == 5
        assert res.state == "partial"  # fewer than 32 and history still being collected

    def test_filtered_list_caps_at_32(self, harness: ProductTestHarness) -> None:
        ids = self._history(harness)
        res = harness.service.recent_matches("steam", "WiskyNINJA", "competitive", "squad-fpp")
        expected = [m for i, m in enumerate(ids[:75]) if i % 4 != 0][:32]
        assert [m.match_id for m in res.matches] == expected
        assert res.state == "ready"

    def test_unfiltered_list_is_still_the_newest_window(self, harness: ProductTestHarness) -> None:
        ids = self._history(harness)
        res = harness.service.recent_matches("steam", "WiskyNINJA")
        assert [m.match_id for m in res.matches] == list(ids[:RECENT_MATCH_WINDOW])
        assert res.match_type is None and res.game_mode is None

    def test_failed_matches_are_not_counted_as_collecting(self, harness: ProductTestHarness) -> None:
        harness.persist_player("steam", "WiskyNINJA", match_ids=("a", "b"))
        harness.repository.persist_match_header(header("a", "official", "duo"))
        harness.repository.mark_match_failed("steam", "b")
        harness.session.commit()
        res = harness.service.recent_matches("steam", "WiskyNINJA", "official", "duo")
        assert [m.match_id for m in res.matches] == ["a"]
        assert res.unresolved_match_count == 0
        assert res.state == "ready"

    @pytest.mark.parametrize(
        ("match_type", "game_mode"),
        [("official", None), (None, "squad"), ("airoyale", "squad"), ("official", "tdm")],
    )
    def test_invalid_filters_are_rejected(self, harness: ProductTestHarness, match_type: str | None, game_mode: str | None) -> None:
        harness.persist_player("steam", "WiskyNINJA")
        with pytest.raises(PubgValidationError):
            harness.service.recent_matches("steam", "WiskyNINJA", match_type, game_mode)

    def test_opening_a_header_only_match_upgrades_it(self, harness: ProductTestHarness) -> None:
        harness.persist_player("steam", "WiskyNINJA", match_ids=("h-1",))
        harness.repository.persist_match_header(header("h-1", "official", "squad"))
        harness.session.commit()
        detail = harness.service.match_detail("steam", "h-1")
        # stats are final; the full analysis was queued, so the match reads "analysing", not "partial"
        assert detail.state == "pending"
        assert [j["match_id"] for j in harness.enqueued_jobs] == ["h-1"]
        combat = harness.service.match_combat("steam", "h-1", ME)
        assert combat.state == "pending"
