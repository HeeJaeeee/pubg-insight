from typing import Never

from fastapi import Response, status
from pytest import MonkeyPatch
from redis import Redis

from pubg_insight.api import app as api_app
from pubg_insight.settings import Settings


def test_health_live() -> None:
    assert api_app.health_live() == {"status": "ok", "service": "api"}


def test_health_ready_when_dependencies_are_healthy(monkeypatch: MonkeyPatch) -> None:
    monkeypatch.setattr(
        api_app,
        "load_settings",
        lambda: Settings(environment="test", database_url="postgresql://db", redis_url="redis://cache"),
    )
    monkeypatch.setattr(api_app, "_postgres_ready", lambda _: True)
    monkeypatch.setattr(api_app, "_redis_ready", lambda _: True)

    response = Response()
    payload = api_app.health_ready(response)

    assert response.status_code == status.HTTP_200_OK
    assert payload == {"status": "ok", "checks": {"postgres": True, "redis": True}}


def test_health_ready_fails_closed_when_dependency_is_unavailable(monkeypatch: MonkeyPatch) -> None:
    monkeypatch.setattr(
        api_app,
        "load_settings",
        lambda: Settings(environment="test", database_url="postgresql://db", redis_url="redis://cache"),
    )
    monkeypatch.setattr(api_app, "_postgres_ready", lambda _: True)
    monkeypatch.setattr(api_app, "_redis_ready", lambda _: False)

    response = Response()
    payload = api_app.health_ready(response)

    assert response.status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    assert payload == {"status": "not_ready", "checks": {"postgres": True, "redis": False}}


def test_postgres_ready_does_not_swallow_unexpected_errors(monkeypatch: MonkeyPatch) -> None:
    class UnexpectedEngine:
        def connect(self) -> Never:
            raise RuntimeError("unexpected")

        def dispose(self) -> None:
            pass

    monkeypatch.setattr(api_app, "create_engine", lambda *_args, **_kwargs: UnexpectedEngine())

    try:
        api_app._postgres_ready("postgresql://db")
    except RuntimeError as exc:
        assert str(exc) == "unexpected"
    else:
        raise AssertionError("unexpected runtime error was swallowed")


def test_redis_ready_does_not_swallow_unexpected_errors(monkeypatch: MonkeyPatch) -> None:
    class UnexpectedRedis:
        def ping(self) -> bool:
            raise RuntimeError("unexpected")

        def close(self) -> None:
            pass

    monkeypatch.setattr(Redis, "from_url", lambda *_args, **_kwargs: UnexpectedRedis())

    try:
        api_app._redis_ready("redis://cache")
    except RuntimeError as exc:
        assert str(exc) == "unexpected"
    else:
        raise AssertionError("unexpected runtime error was swallowed")
