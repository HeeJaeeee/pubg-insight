from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from redis.exceptions import RedisError

from pubg_insight.api.app import app
from pubg_insight.api.dependencies import get_product_service
from pubg_insight.services.product import ProductService
from tests.test_product_service import ProductTestHarness


@pytest.fixture
def harness():
    h = ProductTestHarness()
    yield h
    h.close()


def readonly(h):
    return ProductService(h.repository, pubg_client=h.client, allow_acquisition=False,
                          player_refresh_enqueuer=h.mock_ingestion_service,
                          summary_refresh_enqueuer=h.mock_ingestion_service)


def test_cold_anonymous_player_does_not_call_pubg(harness):
    service = readonly(harness)
    with pytest.raises(Exception) as exc:
        service.resolve_player('steam', 'UnknownNonexistentPlayer')
    assert type(exc.value).__name__ == 'HumanVerificationRequired'
    assert harness.client.player_calls == 0


def test_stale_anonymous_player_does_not_enqueue(harness):
    harness.persist_player('steam', 'WiskyNINJA')
    service = readonly(harness)
    service._player_snapshot_is_stale = lambda player: True
    assert service.resolve_player('steam', 'WiskyNINJA').state == 'stale'
    service._enqueue_summary_refresh('lifetime', 'steam', 'WiskyNINJA', None)
    service._enqueue_match('steam', 'm', 'account.test')
    service._enqueue_match_header('steam', 'm')
    service._requeue_orphans(harness.repository.load_player_by_name('steam', 'WiskyNINJA'), ['match-1'])
    harness.mock_ingestion_service.assert_not_called()
    assert harness.client.player_calls == 0


def test_manual_refresh_requires_verification_before_cooldown(harness):
    cooldown = MagicMock()
    with pytest.raises(Exception) as exc:
        readonly(harness).request_player_refresh('steam', 'Unknown', cooldown)
    assert type(exc.value).__name__ == 'HumanVerificationRequired'
    cooldown.acquire.assert_not_called()


def test_http_cold_player_is_428_not_false_404(harness, monkeypatch):
    monkeypatch.setenv('APP_ENV', 'local')
    repository = MagicMock()
    repository.load_player_by_name.return_value = None
    app.dependency_overrides[get_product_service] = lambda: ProductService(
        repository, pubg_client=harness.client, allow_acquisition=False)
    try:
        response = TestClient(app).get('/api/v1/players/steam/Unknown')
        assert response.status_code == 428
        assert response.json()['detail']['code'] == 'HUMAN_VERIFICATION_REQUIRED'
        assert 'no-store' in response.headers['cache-control']
        assert harness.client.player_calls == 0
    finally:
        app.dependency_overrides.clear()


def test_scoped_grant_validation():
    import hashlib
    import json

    from pubg_insight.acquisition import has_acquisition_grant

    token = 'a' * 64
    store = MagicMock()
    store.get.return_value = json.dumps({'ip': '198.51.100.1', 'scope': '/api/v1/players/steam/A',
                                         'expires': datetime.now(UTC).timestamp() + 600})
    assert has_acquisition_grant(store, token, '198.51.100.1', '/api/v1/players/steam/A/lifetime')
    store.get.assert_called_with('abuse:pubg:grant:' + hashlib.sha256(token.encode()).hexdigest())
    assert not has_acquisition_grant(store, token, '198.51.100.2', '/api/v1/players/steam/A')
    assert not has_acquisition_grant(store, token, '198.51.100.1', '/api/v1/players/steam/AB')
    assert not has_acquisition_grant(store, token, '198.51.100.1', '/api/v1/players/steam/B')
    assert not has_acquisition_grant(store, 'spoof', '198.51.100.1', '/api/v1/players/steam/A')
    store.get.return_value = json.dumps({'ip': '198.51.100.1', 'scope': '/api/v1/players/steam/A',
                                         'expires': (datetime.now(UTC) - timedelta(seconds=1)).timestamp()})
    assert not has_acquisition_grant(store, token, '198.51.100.1', '/api/v1/players/steam/A')
    store.get.side_effect = RedisError('offline')
    from pubg_insight.security import AbuseControlUnavailable

    with pytest.raises(AbuseControlUnavailable):
        has_acquisition_grant(store, token, '198.51.100.1', '/api/v1/players/steam/A')
