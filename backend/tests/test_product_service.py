from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.domain.ingestion import NormalizedMatchBundle, PlayerSnapshot
from pubg_insight.pubg.errors import PubgNotFoundError, PubgValidationError
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base
from pubg_insight.telemetry.events import WeaponUseEvidence

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"


def fixture_player_document(player_name: str = "WiskyNINJA") -> dict[str, Any]:
    data = json.loads((FIXTURES / "player.json").read_text(encoding="utf-8"))
    # Ensure player name in fixture matches
    data["data"][0]["attributes"]["name"] = player_name
    return data


def fixture_match_bundle() -> NormalizedMatchBundle:
    match_doc = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    attack = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))
    attach = json.loads((FIXTURES / "telemetry/attach.json").read_text(encoding="utf-8"))
    detach = json.loads((FIXTURES / "telemetry/detach.json").read_text(encoding="utf-8"))
    damage = json.loads((FIXTURES / "telemetry/damage.json").read_text(encoding="utf-8"))
    kill = json.loads((FIXTURES / "telemetry/kill.json").read_text(encoding="utf-8"))
    match_end = json.loads((FIXTURES / "telemetry/match_end.json").read_text(encoding="utf-8"))
    raw_events = attack + attach + detach + damage + kill + match_end
    from pubg_insight.pubg.normalizer import normalize_match_bundle

    return normalize_match_bundle(match_doc, raw_events)


def fixture_match_bundle_with_blank_and_unknown_weapon() -> NormalizedMatchBundle:
    bundle = fixture_match_bundle()
    extra_weapon_uses = (
        WeaponUseEvidence(
            attack_id=900001,
            player_account_id="account.0000000000000001",
            weapon_item_id="",
            occurred_at="2026-01-02T00:00:30Z",
        ),
        WeaponUseEvidence(
            attack_id=900002,
            player_account_id="account.0000000000000001",
            weapon_item_id="Item_Weapon_FutureNotInDictionary_C",
            occurred_at="2026-01-02T00:00:31Z",
        ),
    )
    return replace(
        bundle,
        events=replace(
            bundle.events,
            weapon_uses=(*bundle.events.weapon_uses, *extra_weapon_uses),
        ),
    )



class ExplodingMatchClient:
    """Mock PubgClient that allows get_player but asserts if match/telemetry is called synchronously."""

    def __init__(self, player_doc: dict[str, Any] | None = None) -> None:
        self.player_calls = 0
        self._player_doc = player_doc or fixture_player_document()

    def get_player(self, platform: str, player_name: str) -> dict[str, Any]:
        self.player_calls += 1
        if player_name == "UnknownNonexistentPlayer":
            raise PubgNotFoundError("Player not found")
        return self._player_doc

    def get_match(self, platform: str, match_id: str) -> dict[str, Any]:
        raise AssertionError("player search must not fetch matches synchronously")

    def get_telemetry(self, url: str) -> list[dict[str, Any]]:
        raise AssertionError("player search must not fetch telemetry synchronously")


class ProductTestHarness:
    """Test harness setting up SQLite in-memory DB, repository, and ProductService."""

    def __init__(self) -> None:
        self.engine = create_engine("sqlite://")
        self.connection = self.engine.connect()
        self.connection.execute(text("ATTACH DATABASE '' AS app"))
        self.connection.commit()
        Base.metadata.create_all(self.connection)
        self.session_factory = sessionmaker(bind=self.connection, expire_on_commit=False)
        self.session: Session = self.session_factory()
        self.repository = IngestionRepository(self.session)
        self.client = ExplodingMatchClient()
        self.enqueued_jobs: list[dict[str, Any]] = []

        # Mock queue / ingestion service
        self.mock_ingestion_service = MagicMock()

        def fake_enqueue_match(platform: str, match_id: str) -> str:
            self.enqueued_jobs.append({"platform": platform, "match_id": match_id})
            return f"job-{match_id}"

        self.mock_ingestion_service.enqueue_match_job.side_effect = fake_enqueue_match

        from typing import cast

        from pubg_insight.services.product import ProductService

        self.service = ProductService(
            repository=self.repository,
            pubg_client=cast(Any, self.client),
            ingestion_service=self.mock_ingestion_service,
        )

    @property
    def enqueued_match_count(self) -> int:
        return len(self.enqueued_jobs)

    def persist_player(
        self,
        platform: str,
        player_name: str,
        account_id: str = "account.0000000000000001",
        match_ids: tuple[str, ...] = ("match-1", "match-2"),
    ) -> PlayerSnapshot:
        snap = PlayerSnapshot(
            platform=platform,
            account_id=account_id,
            player_name=player_name,
            match_ids=match_ids,
        )
        self.repository.upsert_player(snap)
        self.repository.replace_player_match_refs(platform, account_id, match_ids)
        self.session.commit()
        return snap

    def persist_bundle(self, bundle: NormalizedMatchBundle) -> None:
        self.repository.persist_normalized_match(bundle)
        self.session.commit()

    def close(self) -> None:
        self.session.close()
        self.connection.close()
        self.engine.dispose()


@pytest.fixture
def product_harness():
    harness = ProductTestHarness()
    yield harness
    harness.close()


class TestRepositoryLoadPlayerByName:
    def test_load_player_by_name_returns_persisted_player(self, product_harness: ProductTestHarness) -> None:
        product_harness.persist_player("steam", "WiskyNINJA", account_id="account.wisky")
        loaded = product_harness.repository.load_player_by_name("steam", "WiskyNINJA")

        assert loaded is not None
        assert loaded.player_name == "WiskyNINJA"
        assert loaded.account_id == "account.wisky"
        assert loaded.platform == "steam"
        assert len(loaded.match_ids) == 2

    def test_load_player_by_name_returns_none_when_missing(self, product_harness: ProductTestHarness) -> None:
        loaded = product_harness.repository.load_player_by_name("steam", "NoSuchPlayer")
        assert loaded is None


class TestProductServiceResolvePlayer:
    def test_resolve_player_cache_miss_only_discovers_player(self, product_harness: ProductTestHarness) -> None:
        result = product_harness.service.resolve_player("steam", "WiskyNINJA")

        assert result.player_name == "WiskyNINJA"
        assert result.platform == "steam"
        assert result.state == "pending"
        assert product_harness.client.player_calls == 1
        assert 0 < product_harness.enqueued_match_count <= 32

    def test_resolve_player_cache_hit_uses_persisted_identity(self, product_harness: ProductTestHarness) -> None:
        product_harness.persist_player("steam", "WiskyNINJA")
        result = product_harness.service.resolve_player("steam", "WiskyNINJA")

        assert result.player_name == "WiskyNINJA"
        assert product_harness.client.player_calls == 0

    def test_resolve_player_not_found_raises_not_found(self, product_harness: ProductTestHarness) -> None:
        from pubg_insight.services.product import PlayerNotFoundError

        with pytest.raises(PlayerNotFoundError):
            product_harness.service.resolve_player("steam", "UnknownNonexistentPlayer")

    def test_resolve_player_invalid_platform_raises_validation_error(self, product_harness: ProductTestHarness) -> None:
        with pytest.raises(PubgValidationError):
            product_harness.service.resolve_player("nintendo_switch", "WiskyNINJA")

    def test_resolve_player_enqueues_max_32_matches(self, product_harness: ProductTestHarness) -> None:
        result = product_harness.service.resolve_player("steam", "WiskyNINJA")
        assert product_harness.enqueued_match_count <= 32
        assert result.discovered_match_count <= 32

    def test_resolve_player_stale_fallback_when_refresh_fails(self, product_harness: ProductTestHarness) -> None:
        from pubg_insight.pubg.errors import PubgTransientError

        product_harness.persist_player("steam", "WiskyNINJA")
        # Simulate upstream failure during refresh
        product_harness.client.get_player = MagicMock(side_effect=PubgTransientError("Upstream 503"))  # type: ignore[method-assign]

        result = product_harness.service.resolve_player("steam", "WiskyNINJA", refresh=True)

        assert result.player_name == "WiskyNINJA"
        assert result.state == "stale"


class TestProductServiceRecentMatches:
    def test_recent_matches_returns_max_32_ordered_matches(self, product_harness: ProductTestHarness) -> None:
        match_ids = tuple(f"match-{i:02d}" for i in range(40))
        product_harness.persist_player("steam", "WiskyNINJA", match_ids=match_ids)

        result = product_harness.service.recent_matches("steam", "WiskyNINJA")

        assert result.player_name == "WiskyNINJA"
        assert result.platform == "steam"
        assert len(result.matches) == 32
        assert [m.match_id for m in result.matches] == list(match_ids[:32])
        assert all(m.state == "pending" for m in result.matches)
        assert result.state == "pending"

    def test_recent_matches_complete_match_includes_ended_at_and_placement(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.recent_matches("steam", "WiskyNINJA")

        assert result.state == "ready"
        assert len(result.matches) == 1
        m = result.matches[0]
        assert m.match_id == bundle.match.match_id
        assert m.state == "ready"
        assert m.ended_at == bundle.match.ended_at
        assert m.placement == 3

    def test_recent_matches_not_found_raises_player_not_found(
        self, product_harness: ProductTestHarness
    ) -> None:
        from pubg_insight.services.product import PlayerNotFoundError

        with pytest.raises(PlayerNotFoundError):
            product_harness.service.recent_matches("steam", "NoSuchPlayer")

    def test_recent_matches_no_raw_telemetry_leakage(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.recent_matches("steam", "WiskyNINJA")
        dump = result.model_dump()
        dump_str = json.dumps(dump)
        assert "events" not in dump_str
        assert "weapon_uses" not in dump_str
        # Official match-document stats (damage_dealt) are allowed since Task 8
        # (ADR 0003); telemetry-derived per-weapon damage keys are not.
        telemetry_keys = {"damage", "weapons", "weapon_damage", "events"}
        for item in dump["matches"]:
            assert telemetry_keys.isdisjoint(item.keys())


class TestProductServiceMatchDetail:
    def test_match_detail_returns_normalized_participants_and_weapons(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)

        result = product_harness.service.match_detail("steam", bundle.match.match_id)

        assert result.match_id == bundle.match.match_id
        assert result.platform == "steam"
        assert result.state == "ready"
        assert result.ended_at == bundle.match.ended_at
        assert len(result.participants) > 0
        p1 = next(p for p in result.participants if p.account_id == "account.0000000000000001")
        assert p1.player_name == "WiskyNINJA"
        assert p1.placement == 3
        assert len(p1.weapons) > 0
        w = p1.weapons[0]
        assert w.weapon_item_id == "Item_Weapon_M416_C"
        assert w.damage > 0

    def test_match_detail_excludes_blank_weapon_identity_but_preserves_unknown_ids(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle_with_blank_and_unknown_weapon()
        product_harness.persist_bundle(bundle)

        result = product_harness.service.match_detail("steam", bundle.match.match_id)

        participant = next(
            p
            for p in result.participants
            if p.account_id == "account.0000000000000001"
        )
        weapon_ids = [weapon.weapon_item_id for weapon in participant.weapons]
        assert "" not in weapon_ids
        assert "Item_Weapon_FutureNotInDictionary_C" in weapon_ids

    def test_match_detail_not_found_raises_match_not_found(
        self, product_harness: ProductTestHarness
    ) -> None:
        from pubg_insight.services.product import MatchNotFoundError

        with pytest.raises(MatchNotFoundError):
            product_harness.service.match_detail("steam", "nonexistent-match")

    def test_match_detail_no_raw_telemetry_leakage(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)

        result = product_harness.service.match_detail("steam", bundle.match.match_id)
        dump = result.model_dump()
        dump_str = json.dumps(dump)
        assert "events" not in dump_str
        assert "telemetry_url" not in dump_str


class TestProductServiceWeaponAnalytics:
    def test_weapon_analytics_discovers_raw_weapon_ids_and_delegates(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.weapon_analytics("steam", "WiskyNINJA")

        assert result.player_name == "WiskyNINJA"
        assert result.platform == "steam"
        assert result.state == "ready"
        assert result.provenance.parser_version == "1.0.0"
        assert result.provenance.metric_definition_version == "1.0.0"
        weapon_ids = [w.weapon_item_id for w in result.weapons]
        assert "Item_Weapon_M416_C" in weapon_ids
        assert "Item_Weapon_SCAR-L_C" in weapon_ids

        m416 = next(w for w in result.weapons if w.weapon_item_id == "Item_Weapon_M416_C")
        assert m416.kills == 1
        assert m416.damage == 37.5
        assert m416.usage_match_count == 1
        assert m416.average_placement_when_used == 3.0

    def test_weapon_analytics_reports_in_flight_matches_and_serves_l1_by_fingerprint(
        self, product_harness: ProductTestHarness
    ) -> None:
        from pubg_insight.serving.response_cache import InMemoryResponseCache

        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id, "match-not-ingested-yet"),
        )
        product_harness.service._response_cache = InMemoryResponseCache()

        first = product_harness.service.weapon_analytics("steam", "WiskyNINJA")
        assert first.state == "partial"
        assert first.pending_match_count == 1  # the unknown ref is still being ingested
        m416 = next(w for w in first.weapons if w.weapon_item_id == "Item_Weapon_M416_C")
        assert m416.attack_count >= 1
        assert m416.hit_count >= 1

        # unchanged ingestion state -> the L1 payload answers without re-reading the telemetry sample
        original = product_harness.repository.load_match_sample
        product_harness.repository.load_match_sample = MagicMock(side_effect=AssertionError("sample reloaded"))  # type: ignore[method-assign]
        second = product_harness.service.weapon_analytics("steam", "WiskyNINJA")
        assert second.model_dump() == first.model_dump()
        product_harness.repository.load_match_sample = original  # type: ignore[method-assign]
        attach_first = product_harness.service.attachment_analytics("steam", "WiskyNINJA", "Item_Weapon_M416_C")
        assert attach_first.pending_match_count == 1
        product_harness.repository.load_match_sample = MagicMock(side_effect=AssertionError("sample reloaded"))  # type: ignore[method-assign]
        attach_second = product_harness.service.attachment_analytics("steam", "WiskyNINJA", "Item_Weapon_M416_C")
        assert attach_second.model_dump() == attach_first.model_dump()

        # a ref change (new fingerprint) recomputes instead of serving the old payload
        product_harness.repository.load_match_sample = original  # type: ignore[method-assign]
        product_harness.persist_player(
            "steam", "WiskyNINJA", account_id="account.0000000000000001", match_ids=(bundle.match.match_id,)
        )
        third = product_harness.service.weapon_analytics("steam", "WiskyNINJA")
        assert third.state == "ready"
        assert third.pending_match_count == 0

    def test_weapon_analytics_excludes_blank_identity_but_preserves_unknown_ids(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle_with_blank_and_unknown_weapon()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.weapon_analytics("steam", "WiskyNINJA")

        weapon_ids = [weapon.weapon_item_id for weapon in result.weapons]
        assert "" not in weapon_ids
        assert "Item_Weapon_FutureNotInDictionary_C" in weapon_ids

    def test_weapon_analytics_empty_sample_produces_empty_collection(
        self, product_harness: ProductTestHarness
    ) -> None:
        product_harness.persist_player("steam", "WiskyNINJA", match_ids=())

        result = product_harness.service.weapon_analytics("steam", "WiskyNINJA")

        assert result.player_name == "WiskyNINJA"
        assert result.weapons == []
        assert result.provenance.sample_size == 0

    def test_weapon_analytics_not_found_raises_player_not_found(
        self, product_harness: ProductTestHarness
    ) -> None:
        from pubg_insight.services.product import PlayerNotFoundError

        with pytest.raises(PlayerNotFoundError):
            product_harness.service.weapon_analytics("steam", "NoSuchPlayer")

    def test_weapon_analytics_invalid_platform_raises_validation_error(
        self, product_harness: ProductTestHarness
    ) -> None:
        with pytest.raises(PubgValidationError):
            product_harness.service.weapon_analytics("bad_platform", "WiskyNINJA")

    def test_weapon_analytics_deterministic_ordering_and_delegation(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.weapon_analytics("steam", "WiskyNINJA")

        weapon_ids = [w.weapon_item_id for w in result.weapons]
        assert weapon_ids == sorted(weapon_ids)

        sample = product_harness.repository.load_match_sample("steam", "account.0000000000000001", limit=32)
        from pubg_insight.analytics.metrics import weapon_metrics

        for weapon_item in result.weapons:
            frozen = weapon_metrics(sample, "account.0000000000000001", weapon_item.weapon_item_id)
            assert weapon_item.usage_match_count == frozen.usage_match_count
            assert weapon_item.valid_match_count == frozen.valid_match_count
            assert weapon_item.usage_rate == frozen.usage_rate
            assert weapon_item.kills == frozen.kills
            assert weapon_item.damage == frozen.damage
            assert weapon_item.average_placement_when_used == frozen.average_placement_when_used
            assert weapon_item.top10_rate_when_used == frozen.top10_rate_when_used
            assert weapon_item.provenance.parser_version == "1.0.0"
            assert weapon_item.provenance.metric_definition_version == "1.0.0"


class TestProductServiceAttachmentAnalytics:
    def test_attachment_analytics_discovers_transitions_and_delegates(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.attachment_analytics(
            "steam", "WiskyNINJA", "Item_Weapon_M416_C"
        )

        assert result.player_name == "WiskyNINJA"
        assert result.platform == "steam"
        assert result.weapon_item_id == "Item_Weapon_M416_C"
        assert result.state == "ready"
        assert result.provenance.parser_version == "1.0.0"
        assert result.provenance.metric_definition_version == "1.0.0"
        attachment_ids = [a.attachment_item_id for a in result.attachments]
        assert attachment_ids == sorted(attachment_ids)
        assert "Item_Attach_Weapon_Upper_ACOG_01_C" in attachment_ids
        assert "Item_Attach_Weapon_Muzzle_Suppressor_Large_C" in attachment_ids

        sample = product_harness.repository.load_match_sample("steam", "account.0000000000000001", limit=32)
        from pubg_insight.analytics.metrics import attachment_metrics

        for attach_item in result.attachments:
            frozen = attachment_metrics(
                sample, "account.0000000000000001", "Item_Weapon_M416_C", attach_item.attachment_item_id
            )
            assert attach_item.attachment_usage_match_count == frozen.attachment_usage_match_count
            assert attach_item.weapon_usage_match_count == frozen.weapon_usage_match_count
            assert attach_item.attachment_usage_rate == frozen.attachment_usage_rate
            assert attach_item.average_placement_when_used == frozen.average_placement_when_used
            assert attach_item.top10_rate_when_used == frozen.top10_rate_when_used

    def test_attachment_analytics_weapon_with_no_attachments_returns_empty(
        self, product_harness: ProductTestHarness
    ) -> None:
        bundle = fixture_match_bundle()
        product_harness.persist_bundle(bundle)
        product_harness.persist_player(
            "steam",
            "WiskyNINJA",
            account_id="account.0000000000000001",
            match_ids=(bundle.match.match_id,),
        )

        result = product_harness.service.attachment_analytics(
            "steam", "WiskyNINJA", "Item_Weapon_SCAR-L_C"
        )

        assert result.player_name == "WiskyNINJA"
        assert result.weapon_item_id == "Item_Weapon_SCAR-L_C"
        assert result.attachments == []
        assert result.state == "ready"

    def test_attachment_analytics_empty_sample_returns_empty(
        self, product_harness: ProductTestHarness
    ) -> None:
        product_harness.persist_player("steam", "WiskyNINJA", match_ids=())

        result = product_harness.service.attachment_analytics(
            "steam", "WiskyNINJA", "Item_Weapon_M416_C"
        )

        assert result.attachments == []
        assert result.provenance.sample_size == 0

    def test_attachment_analytics_player_not_found(
        self, product_harness: ProductTestHarness
    ) -> None:
        from pubg_insight.services.product import PlayerNotFoundError

        with pytest.raises(PlayerNotFoundError):
            product_harness.service.attachment_analytics("steam", "NoSuchPlayer", "Item_Weapon_M416_C")

    def test_attachment_analytics_invalid_platform(
        self, product_harness: ProductTestHarness
    ) -> None:
        with pytest.raises(PubgValidationError):
            product_harness.service.attachment_analytics("bad_plat", "WiskyNINJA", "Item_Weapon_M416_C")






class TestProductServiceLeaderboardMissing:
    def test_missing_board_is_cached_briefly(self, product_harness, monkeypatch):
        """A 404 board (season rollover) must not be served empty for the full leaderboard TTL."""
        from pubg_insight.services import product as product_module

        service = product_harness.service
        client = MagicMock()
        client.get_leaderboard.side_effect = PubgNotFoundError("no board")
        monkeypatch.setattr(service, "_require_pubg_client", lambda: client)
        monkeypatch.setattr(service, "_resolve_requested_season_id", lambda *a, **k: ("division.bro.official.pc-2018-44", False))
        stored: list[int] = []
        monkeypatch.setattr(service, "_store_cache", lambda **kw: stored.append(kw["ttl_seconds"]))

        result = service.leaderboard("pc-as", "squad-fpp")

        assert result.entries == []
        assert stored == [product_module.LEADERBOARD_MISSING_TTL_SECONDS]
        assert product_module.LEADERBOARD_MISSING_TTL_SECONDS < product_module.LEADERBOARD_TTL_SECONDS

    def test_empty_200_board_is_cached_briefly_too(self, product_harness, monkeypatch):
        from pubg_insight.services import product as product_module

        service = product_harness.service
        client = MagicMock()
        client.get_leaderboard.return_value = {"data": {"attributes": {}, "relationships": {}}, "included": []}
        monkeypatch.setattr(service, "_require_pubg_client", lambda: client)
        monkeypatch.setattr(service, "_resolve_requested_season_id", lambda *a, **k: ("division.bro.official.pc-2018-44", False))
        stored: list[int] = []
        monkeypatch.setattr(service, "_store_cache", lambda **kw: stored.append(kw["ttl_seconds"]))

        assert service.leaderboard("pc-as", "squad-fpp").entries == []
        assert stored == [product_module.LEADERBOARD_MISSING_TTL_SECONDS]
