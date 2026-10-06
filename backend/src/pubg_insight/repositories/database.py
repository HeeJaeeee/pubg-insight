from __future__ import annotations

from collections.abc import Generator
from contextlib import contextmanager

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.settings import load_settings


def get_engine(url: str | None = None) -> Engine:
    """Create SQLAlchemy engine using specified URL or settings default."""
    if url is None:
        settings = load_settings()
        if not settings.database_url:
            raise ValueError("DATABASE_URL is not configured")
        url = settings.database_url
    return create_engine(url, pool_pre_ping=True)


def get_session_factory(engine: Engine | None = None) -> sessionmaker[Session]:
    """Create a configured sessionmaker for the given or default engine."""
    eng = engine or get_engine()
    return sessionmaker(bind=eng, expire_on_commit=False)


@contextmanager
def session_scope(factory: sessionmaker[Session] | None = None) -> Generator[Session]:
    """Provide a transactional scope around a series of operations."""
    session_maker = factory or get_session_factory()
    session = session_maker()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
