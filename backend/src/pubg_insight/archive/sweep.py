"""Member archive sweep (run by a systemd timer: python -m pubg_insight.archive.sweep).

For every player a member tracks (default player + newest favourites) it queues the normal background
ingestion, so new matches are stored before PUBG drops them (about 14 days), and records one ranked
snapshot per day for the rank-history graph. It reuses the worker's background-priority PUBG budget, so
visitors are never starved; a rate limit simply ends the sweep and the next run continues.
"""

from __future__ import annotations

import json
import logging

from pubg_insight.archive import store
from pubg_insight.jobs.ingestion import _background_client
from pubg_insight.jobs.queue import enqueue_player_ingestion
from pubg_insight.pubg.client import PubgClientConfig
from pubg_insight.pubg.errors import PubgPrivacyProtectedError, PubgRateLimited
from pubg_insight.repositories.database import session_scope
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.services.product import PlayerPrivacyProtectedError, ProductService
from pubg_insight.settings import load_settings

log = logging.getLogger("pubg_insight.archive")


def run_sweep() -> dict[str, int]:
    counts = {"tracked": 0, "queued": 0, "snapshots": 0, "skipped": 0, "errors": 0}
    client = _background_client(PubgClientConfig.from_settings(load_settings()))
    today = store.kst_today()
    with session_scope() as session:
        players = store.all_tracked(session)
        counts["tracked"] = len(players)
        service = ProductService(repository=IngestionRepository(session), pubg_client=client)
        # Pass 1: queue ingestion for everyone first. Archiving before PUBG's ~14 day expiry is what matters,
        # so it must not wait behind (or be cut short by) the ranked-snapshot budget below.
        # ponytail: discovery is by nickname, so a renamed tracked player silently stops archiving;
        # upgrade path is lookup by account id (filter[playerIds]).
        for p in players:
            try:
                enqueue_player_ingestion(p.platform, p.player_name)
                counts["queued"] += 1
            except Exception:
                counts["errors"] += 1
                log.exception("archive sweep: could not queue %s/%s", p.platform, p.player_name)
        # Pass 2: one ranked snapshot per player per day.
        for p in players:
            try:
                if store.has_snapshot(session, p.platform, p.account_id, today):
                    continue
                summary = service.ranked_summary(p.platform, p.player_name, "current", refresh=True)
                counts["snapshots"] += store.save_snapshot(session, summary, today)
                session.commit()
            except PubgRateLimited:
                log.warning("archive sweep: rate limited, snapshots continue next run")
                break
            except (PubgPrivacyProtectedError, PlayerPrivacyProtectedError):
                counts["skipped"] += 1  # protected accounts expose nothing: never tracked
            except Exception:
                session.rollback()
                counts["errors"] += 1
                log.exception("archive sweep failed for %s/%s", p.platform, p.player_name)
    return counts


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    counts = run_sweep()
    print(json.dumps(counts))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
