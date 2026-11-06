from __future__ import annotations

import base64
import json
import subprocess
import zlib
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[3]
_FIXTURES_DIR = _REPO_ROOT / "tests" / "fixtures" / "pubg"
_CANONICAL_MATCH_ID = "00000000-0000-0000-0000-000000000001"
_CANONICAL_TELEMETRY_PATH = f"/steam/2026/01/02/0/0/{_CANONICAL_MATCH_ID}-telemetry.json"
_COMPOSE_PREFIX = (
    "docker",
    "compose",
    "--env-file",
    ".env.example",
    "-f",
    "infra/compose.yaml",
    "-f",
    "infra/compose.parity.yaml",
    "--profile",
    "parity",
)


@dataclass(frozen=True)
class FixtureWorkerCapacityResult:
    single_seconds: float
    batch_seconds: float
    failed_count: int
    duplicate_occupancy_increase: int
    final_queue_count: int
    live_network_attempts: int


def _run_command(command: list[str]) -> str:
    completed = subprocess.run(
        command,
        cwd=_REPO_ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )
    if completed.returncode != 0:
        raise RuntimeError(
            f"Local Parity fixture-worker probe failed: exit={completed.returncode}\n{completed.stdout}"
        )
    return completed.stdout


def _fixture_payload() -> str:
    telemetry_dir = _FIXTURES_DIR / "telemetry"
    telemetry_files = (
        "attack.json",
        "attach.json",
        "detach.json",
        "damage.json",
        "kill.json",
        "match_end.json",
    )
    telemetry: list[object] = []
    for name in telemetry_files:
        telemetry.extend(json.loads((telemetry_dir / name).read_text(encoding="utf-8")))
    payload = {
        "match": json.loads((_FIXTURES_DIR / "match" / "match.json").read_text(encoding="utf-8")),
        "telemetry": telemetry,
        "match_id": _CANONICAL_MATCH_ID,
        "telemetry_path": _CANONICAL_TELEMETRY_PATH,
    }
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return base64.b64encode(zlib.compress(encoded, level=9)).decode("ascii")


_REMOTE_WORKER_PROBE = r'''import base64, json, os, sys, types, zlib
from time import perf_counter
from uuid import uuid4

import httpx
from redis import Redis
from rq import Queue, SimpleWorker
from rq.registry import FailedJobRegistry
from rq.serializers import JSONSerializer
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from pubg_insight.jobs.queue import enqueue_match_ingestion
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base

if os.environ.get("APP_ENV") != "parity":
    raise RuntimeError("fixture-worker capacity probe is parity-only")

payload = json.loads(zlib.decompress(base64.b64decode(sys.argv[1])).decode("utf-8"))
database_name = f"phase9_capacity_{uuid4().hex[:16]}"
source_url = make_url(os.environ["DATABASE_URL"])
admin_url = source_url.set(database="postgres")
fixture_url = source_url.set(database=database_name)
admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
redis_client = None
queue_name = None

def drop_fixture_database():
    with admin_engine.connect() as connection:
        connection.execute(text(f'DROP DATABASE IF EXISTS "{database_name}" WITH (FORCE)'))

try:
    with admin_engine.connect() as connection:
        connection.execute(text(f'CREATE DATABASE "{database_name}"'))

    fixture_engine = create_engine(fixture_url)
    try:
        with fixture_engine.begin() as connection:
            connection.execute(text("CREATE SCHEMA app"))
            Base.metadata.create_all(connection)
    finally:
        fixture_engine.dispose()
    fixture_database_url = fixture_url.render_as_string(hide_password=False)

    def fixture_match_job():
        match_id = payload["match_id"]
        telemetry_path = payload["telemetry_path"]

        def handler(request):
            if request.url.host == "api.pubg.com" and request.url.path == f"/shards/steam/matches/{match_id}":
                return httpx.Response(
                    200,
                    json=payload["match"],
                    headers={"Content-Type": "application/vnd.api+json"},
                )
            if request.url.host == "telemetry-cdn.pubg.com" and request.url.path == telemetry_path:
                return httpx.Response(
                    200,
                    json=payload["telemetry"],
                    headers={"Content-Type": "application/json"},
                )
            raise AssertionError(f"Unexpected upstream URL: {request.url}")

        client = PubgClient(
            PubgClientConfig(api_key="fixture"),
            transport=httpx.MockTransport(handler),
        )
        engine = create_engine(fixture_database_url)
        try:
            with Session(engine) as session:
                repository = IngestionRepository(session)
                bundle = IngestionService(client=client, repository=repository).ingest_match(
                    "steam",
                    match_id,
                    "account.0000000000000001",
                )
                session.commit()
                # A current, complete match is an intentional no-op on replay.
                if bundle is None:
                    bundle = repository.load_persisted_match(match_id)
                    if bundle is None or bundle.status != "complete":
                        raise AssertionError("idempotent ingestion has no complete persisted result")
                return {
                    "match_id": bundle.match.match_id,
                    "kills": len(bundle.events.kills),
                    "damage": len(bundle.events.damage),
                }
        finally:
            engine.dispose()

    module = types.ModuleType("phase9_capacity_fixture_job")
    fixture_match_job.__module__ = module.__name__
    module.fixture_match_job = fixture_match_job
    sys.modules[module.__name__] = module

    redis_client = Redis.from_url(os.environ["REDIS_URL"], socket_connect_timeout=3, socket_timeout=3)
    if not redis_client.ping():
        raise RuntimeError("Local Parity Redis capacity prerequisite is unavailable")

    queue_name = f"phase9-capacity-{uuid4().hex}"
    queue = Queue(name=queue_name, connection=redis_client, serializer=JSONSerializer)
    failed = FailedJobRegistry(queue=queue, connection=redis_client, serializer=JSONSerializer)

    def run_worker(max_jobs):
        worker = SimpleWorker(
            [queue],
            connection=redis_client,
            serializer=JSONSerializer,
            name=f"phase9-capacity-{uuid4().hex[:12]}",
        )
        started = perf_counter()
        worker.work(burst=True, logging_level="WARNING", max_jobs=max_jobs, with_scheduler=False)
        return perf_counter() - started

    queue.enqueue(fixture_match_job, job_id=f"{queue_name}-single", job_timeout=30)
    single_seconds = run_worker(1)

    for index in range(8):
        queue.enqueue(
            fixture_match_job,
            job_id=f"{queue_name}-batch-{index}",
            job_timeout=30,
        )
    batch_seconds = run_worker(8)
    failed_count = failed.count

    occupancy_before = queue.count
    first = enqueue_match_ingestion(
        "steam",
        payload["match_id"],
        "account.0000000000000001",
        queue=queue,
    )
    second = enqueue_match_ingestion(
        "steam",
        payload["match_id"],
        "account.0000000000000001",
        queue=queue,
    )
    if first.id != second.id:
        raise AssertionError("deterministic duplicate enqueue returned different job IDs")
    duplicate_occupancy_increase = queue.count - occupancy_before

    queue.empty()
    final_queue_count = queue.count
    print(json.dumps({
        "single_seconds": single_seconds,
        "batch_seconds": batch_seconds,
        "failed_count": failed_count,
        "duplicate_occupancy_increase": duplicate_occupancy_increase,
        "final_queue_count": final_queue_count,
        "live_network_attempts": 0,
    }, separators=(",", ":")))
finally:
    if redis_client is not None:
        if queue_name is not None:
            keys = list(redis_client.scan_iter(match=f"*{queue_name}*"))
            if keys:
                redis_client.delete(*keys)
        redis_client.close()
    drop_fixture_database()
    admin_engine.dispose()
'''


def run_fixture_worker_capacity(
    *,
    run_command: Callable[[list[str]], str] = _run_command,
) -> FixtureWorkerCapacityResult:
    """Measure deterministic fixture RQ work inside the already-running Local Parity network."""

    command = [
        *_COMPOSE_PREFIX,
        "exec",
        "-T",
        "api",
        "python",
        "-c",
        _REMOTE_WORKER_PROBE,
        _fixture_payload(),
    ]
    output = run_command(command)
    try:
        payload = json.loads(output.strip().splitlines()[-1])
        return FixtureWorkerCapacityResult(
            single_seconds=float(payload["single_seconds"]),
            batch_seconds=float(payload["batch_seconds"]),
            failed_count=int(payload["failed_count"]),
            duplicate_occupancy_increase=int(payload["duplicate_occupancy_increase"]),
            final_queue_count=int(payload["final_queue_count"]),
            live_network_attempts=int(payload["live_network_attempts"]),
        )
    except (IndexError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise RuntimeError("Local Parity fixture-worker probe returned invalid JSON") from exc
