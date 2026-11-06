from __future__ import annotations

import argparse
import http.client
import json
import math
import re
import subprocess
import sys
from collections.abc import Callable, Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from pathlib import Path
from time import perf_counter
from types import MappingProxyType

FROZEN_CAPACITY_BUDGETS: Mapping[str, float | int] = MappingProxyType(
    {
        "http_p95_ms": 100.0,
        "dependency_p95_ms": 5.0,
        "production_rss_mib": 768.0,
        "single_service_rss_exclusive_mib": 256.0,
        "rq_single_seconds": 5.0,
        "rq_batch_seconds": 30.0,
        "rq_failed_count": 0,
        "rq_duplicate_occupancy_increase": 1,
    }
)

PARITY_SERVICES = frozenset({"postgres", "redis", "mailpit", "web", "api", "worker", "worker-metered", "apache"})


class CapacityBlocked(RuntimeError):
    """Raised when an explicit runtime prerequisite is not already available."""


@dataclass(frozen=True)
class CapacityMeasurements:
    web_p95_ms: float
    web_http_errors: int
    api_p95_ms: float
    api_http_errors: int
    auth_p95_ms: float
    auth_unexpected_http_errors: int
    postgres_p95_ms: float
    redis_p95_ms: float
    production_rss_mib: float
    web_rss_mib: float
    api_rss_mib: float
    worker_rss_mib: float
    rq_single_seconds: float
    rq_batch_seconds: float
    rq_failed_count: int
    rq_duplicate_occupancy_increase: int


@dataclass(frozen=True)
class CapacityDecision:
    ok: bool
    reasons: tuple[str, ...]


def measurement_to_dict(measurement: CapacityMeasurements) -> dict[str, float | int]:
    return asdict(measurement)


def evaluate_capacity(measurement: CapacityMeasurements) -> CapacityDecision:
    reasons: list[str] = []
    http_budget = float(FROZEN_CAPACITY_BUDGETS["http_p95_ms"])
    dependency_budget = float(FROZEN_CAPACITY_BUDGETS["dependency_p95_ms"])
    total_rss_budget = float(FROZEN_CAPACITY_BUDGETS["production_rss_mib"])
    service_rss_limit = float(FROZEN_CAPACITY_BUDGETS["single_service_rss_exclusive_mib"])

    for field in ("web_p95_ms", "api_p95_ms", "auth_p95_ms"):
        value = float(getattr(measurement, field))
        if value > http_budget:
            reasons.append(f"{field}={value} exceeds {http_budget}")
    for field in ("web_http_errors", "api_http_errors", "auth_unexpected_http_errors"):
        value = int(getattr(measurement, field))
        if value != 0:
            reasons.append(f"{field}={value} must be 0")
    for field in ("postgres_p95_ms", "redis_p95_ms"):
        value = float(getattr(measurement, field))
        if value > dependency_budget:
            reasons.append(f"{field}={value} exceeds {dependency_budget}")

    if measurement.production_rss_mib > total_rss_budget:
        reasons.append(
            f"production_rss_mib={measurement.production_rss_mib} exceeds {total_rss_budget}"
        )
    for field in ("web_rss_mib", "api_rss_mib", "worker_rss_mib"):
        value = float(getattr(measurement, field))
        if value >= service_rss_limit:
            reasons.append(f"{field}={value} must remain below {service_rss_limit}")

    rq_limits = (
        ("rq_single_seconds", float(FROZEN_CAPACITY_BUDGETS["rq_single_seconds"]), ">"),
        ("rq_batch_seconds", float(FROZEN_CAPACITY_BUDGETS["rq_batch_seconds"]), ">"),
        ("rq_failed_count", int(FROZEN_CAPACITY_BUDGETS["rq_failed_count"]), ">"),
        (
            "rq_duplicate_occupancy_increase",
            int(FROZEN_CAPACITY_BUDGETS["rq_duplicate_occupancy_increase"]),
            ">",
        ),
    )
    for field, limit, _comparison in rq_limits:
        value = getattr(measurement, field)
        if value > limit:
            reasons.append(f"{field}={value} exceeds {limit}")

    return CapacityDecision(ok=not reasons, reasons=tuple(reasons))


def _run_command(command: list[str]) -> str:
    completed = subprocess.run(
        command,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )
    if completed.returncode != 0:
        raise CapacityBlocked(
            f"BLOCKED: running Local Parity prerequisite check failed: exit={completed.returncode}"
        )
    return completed.stdout


def require_running_parity(
    *,
    run_command: Callable[[list[str]], str] = _run_command,
) -> tuple[str, ...]:
    command = [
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
        "ps",
        "--status",
        "running",
        "--services",
    ]
    output = run_command(command)
    running = {line.strip() for line in output.splitlines() if line.strip()}
    missing = sorted(PARITY_SERVICES - running)
    if missing:
        raise CapacityBlocked(
            "BLOCKED: Local Parity must already be running; missing: " + ", ".join(missing)
        )
    return tuple(sorted(running))


def _percentile(samples: list[float], quantile: float) -> float:
    if not samples:
        raise ValueError("samples must not be empty")
    ordered = sorted(samples)
    index = max(0, min(len(ordered) - 1, math.ceil(quantile * len(ordered)) - 1))
    return ordered[index]


def _request_once(path: str, expected_status: int, source_ip: str, port: int) -> tuple[float, int]:
    connection = http.client.HTTPConnection(
        "127.0.0.1",
        port,
        timeout=5,
        source_address=(source_ip, 0),
    )
    started = perf_counter()
    try:
        connection.request("GET", path, headers={"Host": "localhost"})
        response = connection.getresponse()
        response.read()
        duration_ms = (perf_counter() - started) * 1000
        return duration_ms, 0 if response.status == expected_status else 1
    except OSError as exc:
        raise CapacityBlocked(f"BLOCKED: Local Parity HTTP probe failed: {type(exc).__name__}") from exc
    finally:
        connection.close()


def _measure_http(
    path: str,
    *,
    expected_status: int,
    request_count: int,
    concurrency: int,
    source_octet: int,
    port: int = 18080,
) -> tuple[float, int]:
    sources = [f"127.{source_octet}.0.{index + 1}" for index in range(concurrency)]
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        futures = [
            pool.submit(_request_once, path, expected_status, sources[index % len(sources)], port)
            for index in range(request_count)
        ]
        results = [future.result() for future in futures]
    latencies = [duration for duration, _error in results]
    errors = sum(error for _duration, error in results)
    return _percentile(latencies, 0.95), errors


def _compose_prefix() -> list[str]:
    return [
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
    ]


def _measure_http_from_parity_service(
    service: str,
    path: str,
    *,
    expected_status: int,
    request_count: int,
    concurrency: int,
    run_command: Callable[[list[str]], str] = _run_command,
) -> tuple[list[float], int]:
    probe = r'''import http.client, json, os, socket, sys
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter
from redis import Redis

path = sys.argv[1]
expected_status = int(sys.argv[2])
request_count = int(sys.argv[3])
concurrency = int(sys.argv[4])

identity_socket = socket.create_connection(("apache", 80), timeout=5)
try:
    client_ip = identity_socket.getsockname()[0]
finally:
    identity_socket.close()

redis = Redis.from_url(os.environ["REDIS_URL"], socket_connect_timeout=2, socket_timeout=2)
admission_key = f"abuse:api:general:{client_ip}"
redis.delete(admission_key)

def request_once(_index):
    connection = http.client.HTTPConnection("apache", 80, timeout=5)
    started = perf_counter()
    try:
        connection.request("GET", path, headers={"Host": "localhost"})
        response = connection.getresponse()
        response.read()
        duration_ms = (perf_counter() - started) * 1000
        return duration_ms, 0 if response.status == expected_status else 1
    finally:
        connection.close()

try:
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        results = list(pool.map(request_once, range(request_count)))
    admission_count = int(redis.get(admission_key) or 0)
finally:
    redis.delete(admission_key)
    redis.close()
print(json.dumps({
    "latencies_ms": [duration for duration, _error in results],
    "errors": sum(error for _duration, error in results),
    "admission_count": admission_count,
}))
'''
    output = run_command(
        [
            *_compose_prefix(),
            "exec",
            "-T",
            service,
            "python",
            "-c",
            probe,
            path,
            str(expected_status),
            str(request_count),
            str(concurrency),
        ]
    )
    try:
        payload = json.loads(output.strip().splitlines()[-1])
        latencies = [float(value) for value in payload["latencies_ms"]]
        errors = int(payload["errors"])
        admission_count = int(payload["admission_count"])
    except (IndexError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise CapacityBlocked("BLOCKED: parity-client HTTP probe returned invalid JSON") from exc
    if len(latencies) != request_count or not 0 <= errors <= request_count:
        raise CapacityBlocked("BLOCKED: parity-client HTTP probe returned an invalid sample count")
    if admission_count != request_count:
        raise CapacityBlocked("BLOCKED: parity-client HTTP probe did not traverse the admission limiter")
    return latencies, errors


def _measure_api_http(
    *,
    run_command: Callable[[list[str]], str] = _run_command,
) -> tuple[float, int]:
    clients = ("api", "worker")
    with ThreadPoolExecutor(max_workers=len(clients)) as pool:
        futures = [
            pool.submit(
                _measure_http_from_parity_service,
                service,
                "/api/v1/__capacity_probe",
                expected_status=404,
                request_count=100,
                concurrency=4,
                run_command=run_command,
            )
            for service in clients
        ]
        results = [future.result() for future in futures]
    latencies = [duration for service_latencies, _errors in results for duration in service_latencies]
    errors = sum(service_errors for _latencies, service_errors in results)
    return _percentile(latencies, 0.95), errors


def _measure_plain_http_from_parity_service(
    service: str,
    path: str,
    *,
    expected_status: int,
    request_count: int,
    concurrency: int,
    run_command: Callable[[list[str]], str] = _run_command,
) -> tuple[list[float], int]:
    probe = r'''import http.client, json, sys
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter

path = sys.argv[1]
expected_status = int(sys.argv[2])
request_count = int(sys.argv[3])
concurrency = int(sys.argv[4])

def request_once(_index):
    connection = http.client.HTTPConnection("apache", 80, timeout=5)
    started = perf_counter()
    try:
        connection.request("GET", path, headers={"Host": "localhost"})
        response = connection.getresponse()
        response.read()
        return (perf_counter() - started) * 1000, 0 if response.status == expected_status else 1
    finally:
        connection.close()

with ThreadPoolExecutor(max_workers=concurrency) as pool:
    results = list(pool.map(request_once, range(request_count)))
print(json.dumps({
    "latencies_ms": [duration for duration, _error in results],
    "errors": sum(error for _duration, error in results),
}))
'''
    output = run_command(
        [
            *_compose_prefix(),
            "exec",
            "-T",
            service,
            "python",
            "-c",
            probe,
            path,
            str(expected_status),
            str(request_count),
            str(concurrency),
        ]
    )
    try:
        payload = json.loads(output.strip().splitlines()[-1])
        latencies = [float(value) for value in payload["latencies_ms"]]
        errors = int(payload["errors"])
    except (IndexError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise CapacityBlocked("BLOCKED: parity-client auth HTTP probe returned invalid JSON") from exc
    if len(latencies) != request_count or not 0 <= errors <= request_count:
        raise CapacityBlocked("BLOCKED: parity-client auth HTTP probe returned an invalid sample count")
    return latencies, errors


def _measure_auth_http(
    *,
    run_command: Callable[[list[str]], str] = _run_command,
) -> tuple[float, int]:
    clients = ("api", "worker")
    with ThreadPoolExecutor(max_workers=len(clients)) as pool:
        futures = [
            pool.submit(
                _measure_plain_http_from_parity_service,
                service,
                "/api/auth/jwks",
                expected_status=200,
                request_count=20,
                concurrency=2,
                run_command=run_command,
            )
            for service in clients
        ]
        results = [future.result() for future in futures]
    latencies = [duration for service_latencies, _errors in results for duration in service_latencies]
    errors = sum(service_errors for _latencies, service_errors in results)
    return _percentile(latencies, 0.95), errors


def _measure_dependencies() -> tuple[float, float]:
    probe = r'''import json, os, time
from redis import Redis
from sqlalchemy import create_engine, text

def p95(samples):
    samples = sorted(samples)
    index = max(0, min(len(samples) - 1, int((0.95 * len(samples) + 0.999999)) - 1))
    return samples[index]

engine = create_engine(os.environ["DATABASE_URL"])
with engine.connect() as connection:
    connection.execute(text("SELECT 1"))
    pg = []
    for _ in range(100):
        started = time.perf_counter()
        connection.execute(text("SELECT 1"))
        pg.append((time.perf_counter() - started) * 1000)
engine.dispose()
redis = Redis.from_url(os.environ["REDIS_URL"], socket_timeout=3)
redis.ping()
rd = []
for _ in range(100):
    started = time.perf_counter()
    redis.ping()
    rd.append((time.perf_counter() - started) * 1000)
redis.close()
print(json.dumps({"postgres_p95_ms": p95(pg), "redis_p95_ms": p95(rd)}))
'''
    output = _run_command([*_compose_prefix(), "exec", "-T", "api", "python", "-c", probe])
    try:
        payload = json.loads(output.strip().splitlines()[-1])
        return float(payload["postgres_p95_ms"]), float(payload["redis_p95_ms"])
    except (IndexError, KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise CapacityBlocked("BLOCKED: dependency capacity probe returned invalid JSON") from exc


_SIZE_RE = re.compile(r"^([0-9]+(?:\.[0-9]+)?)([KMG]?i?B)$", re.IGNORECASE)


def _size_to_mib(value: str) -> float:
    match = _SIZE_RE.fullmatch(value.strip())
    if match is None:
        raise CapacityBlocked(f"BLOCKED: unrecognized Docker memory value: {value!r}")
    amount = float(match.group(1))
    unit = match.group(2).lower()
    if unit == "b":
        return amount / (1024 * 1024)
    if unit in {"kb", "kib"}:
        return amount / 1024
    if unit in {"mb", "mib"}:
        return amount
    if unit in {"gb", "gib"}:
        return amount * 1024
    raise CapacityBlocked(f"BLOCKED: unsupported Docker memory unit: {unit}")


def _service_rss_mib(service: str) -> float:
    container_id = _run_command([*_compose_prefix(), "ps", "-q", service]).strip()
    if not container_id:
        raise CapacityBlocked(f"BLOCKED: Local Parity service missing for RSS probe: {service}")
    usage = _run_command(
        ["docker", "stats", "--no-stream", "--format", "{{.MemUsage}}", container_id]
    ).strip()
    first = usage.split("/", 1)[0].strip()
    return _size_to_mib(first)


def _measure_rss() -> tuple[float, float, float, float]:
    rss = {
        service: _service_rss_mib(service)
        for service in ("web", "api", "worker", "worker-metered", "postgres", "redis", "apache")
    }
    return sum(rss.values()), rss["web"], rss["api"], rss["worker"] + rss["worker-metered"]


def _measure_worker_fixture() -> tuple[float, float, int, int]:
    root = Path(__file__).resolve().parents[2]
    backend_root = root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))
    try:
        from tests.support.phase9_capacity_harness import run_fixture_worker_capacity
    except ModuleNotFoundError as exc:
        raise CapacityBlocked("BLOCKED: Phase 9 worker capacity harness is unavailable") from exc

    result = run_fixture_worker_capacity()
    if result.live_network_attempts != 0 or result.final_queue_count != 0:
        raise CapacityBlocked("BLOCKED: worker capacity harness violated isolation requirements")
    return (
        result.single_seconds,
        result.batch_seconds,
        result.failed_count,
        result.duplicate_occupancy_increase,
    )


def measure_capacity(*, port: int = 18080) -> CapacityMeasurements:
    require_running_parity()
    web_p95, web_errors = _measure_http(
        "/api/health",
        expected_status=200,
        request_count=200,
        concurrency=8,
        source_octet=71,
        port=port,
    )
    api_p95, api_errors = _measure_api_http()
    auth_p95, auth_errors = _measure_auth_http()
    postgres_p95, redis_p95 = _measure_dependencies()
    production_rss, web_rss, api_rss, worker_rss = _measure_rss()
    rq_single, rq_batch, rq_failed, rq_duplicate = _measure_worker_fixture()
    return CapacityMeasurements(
        web_p95_ms=web_p95,
        web_http_errors=web_errors,
        api_p95_ms=api_p95,
        api_http_errors=api_errors,
        auth_p95_ms=auth_p95,
        auth_unexpected_http_errors=auth_errors,
        postgres_p95_ms=postgres_p95,
        redis_p95_ms=redis_p95,
        production_rss_mib=production_rss,
        web_rss_mib=web_rss,
        api_rss_mib=api_rss,
        worker_rss_mib=worker_rss,
        rq_single_seconds=rq_single,
        rq_batch_seconds=rq_batch,
        rq_failed_count=rq_failed,
        rq_duplicate_occupancy_increase=rq_duplicate,
    )


def _cmd_measure(args: argparse.Namespace) -> int:
    try:
        measurements = measure_capacity(port=args.port)
    except CapacityBlocked as exc:
        print(str(exc))
        return 2
    decision = evaluate_capacity(measurements)
    print(
        json.dumps(
            {
                "status": "PASS" if decision.ok else "FAIL",
                "measurements": measurement_to_dict(measurements),
                "reasons": list(decision.reasons),
            },
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
    )
    return 0 if decision.ok else 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="PUBG Insight deterministic Phase 9 capacity probe")
    subparsers = parser.add_subparsers(dest="command", required=True)
    measure = subparsers.add_parser("measure")
    measure.add_argument("--port", type=int, default=18080)
    measure.set_defaults(handler=_cmd_measure)
    return parser


def main() -> int:
    args = build_parser().parse_args()
    return int(args.handler(args))


if __name__ == "__main__":
    raise SystemExit(main())
