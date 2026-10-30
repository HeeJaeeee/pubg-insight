"""Sync official patch notes once (run by a systemd timer: python -m pubg_insight.patchnotes.sync)."""

from __future__ import annotations

import json
import logging

from pubg_insight.patchnotes.source import make_client
from pubg_insight.repositories.database import get_session_factory
from pubg_insight.services.patch_notes import PatchNoteService


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    session = get_session_factory()()
    try:
        with make_client() as client:
            counts = PatchNoteService(session).sync(client)
        session.commit()
    except Exception:
        session.rollback()
        logging.getLogger("pubg_insight.patchnotes").exception("patch-note sync failed")
        return 1
    finally:
        session.close()
    print(json.dumps(counts))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
