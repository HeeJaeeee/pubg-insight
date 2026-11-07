"""Imported once by the RQ worker parent: `rq worker -c pubg_insight.jobs.preload ...`.

RQ forks a work horse per job and resolves the job function inside it, so without this every job paid the full
import of the job modules (about 1.5 s on the OCI ARM host: a no-op job on an already-complete match took
1.56 s, a header-only job 1.85 s). Importing here lets every horse inherit the loaded modules. Import only: no
engine, client or connection may be created at import time (they would be shared across forks).
"""

from pubg_insight.jobs import ingestion as _ingestion  # noqa: F401
from pubg_insight.pubg import ingestion as _pubg_ingestion  # noqa: F401
from pubg_insight.services import product as _product  # noqa: F401
