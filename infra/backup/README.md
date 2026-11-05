# Backup Boundary

**Reconciled 2026-11-05:** the Phase 9/10 sections distinguish the original rollout stages. The current adapter supports both `local` and `oci`; read-only production inventory confirmed daily and weekly backup timers active. That timer observation is not a fresh dump/download/isolated-restore test. See [current status](../../docs/CURRENT_STATUS.md), [release procedures](../../docs/quality/RELEASE_RUNBOOK.md) and [available history](../../docs/CHANGELOG.md).

Phase 9 owns the pre-deployment PostgreSQL backup/restore hardening boundary. PostgreSQL is the authoritative backup target; Redis remains non-authoritative queue/cache/rate-limit/session-support state.

## Phase 9 local adapter

The executable Phase 9 tooling lives under `tools/ops/`:

- `backup.py` creates a PostgreSQL 18 custom-format dump with `--no-owner --no-acl`, a SHA-256, frozen non-sensitive metadata, and an `auth`/`app` schema/table-count manifest.
- `restore_smoke.py` verifies the artifact checksum before restore, refuses the active source logical database as a target, restores only into `source_restore_*`, compares schemas/table counts/app Alembic head, and drops only that disposable target.
- `python tools/projectctl.py verify-backup-restore --proof <proof.json>` validates an explicit proof artifact only. It does not start Docker, create a backup, restore a database, run migrations, or call external services.

At Phase 9 the adapter supported the credential-free destination kind `local` only. Private OCI Object Storage access, bucket upload, retention activation, and production scheduling were Phase 10 prerequisites, subsequently implemented through the Instance Principal adapter below.

## Retention

Retention is frozen by generation count:

- daily: newest 7 successful generations;
- weekly: newest 4 successful generations;
- maximum retained generations: 11.

Retention is selected from backup metadata, not from credential-bearing environment dumps. The local Phase 9 tooling never serializes database DSNs, passwords, Better Auth secrets, PUBG API keys, Redis credentials, OAuth tokens, or environment contents into metadata/proof output.

## Safety invariants

- Never restore into the active Local Fast or production logical database.
- Never use `pg_restore --clean`, `pg_restore --create`, database reset, volume deletion, or Alembic downgrade as part of restore smoke.
- Verify the dump SHA-256 before creating the disposable target.
- A successful restore proof requires both `auth` and `app` schemas, exact table-count equality, the same app Alembic head, and confirmed disposable-target cleanup.
- Backup/restore gates own no hidden setup. Missing runtime/container/artifact/proof prerequisites are explicit failures rather than implicit service startup.

## Phase 10 activation

Phase 10 adds a production OCI Object Storage adapter without adding an OCI Python SDK dependency to repository locks.

The frozen production destination is:

- auth: OCI Instance Principal;
- region: `ap-chuncheon-1`;
- namespace: `axcefdeypwzk`;
- bucket: `pubg-insight-backups`;
- object root: `postgres/`.

The adapter invokes the external OCI CLI only through argument lists; no shell interpolation or static OCI user credential is part of the repository contract. Supported object operations are list, put, get, and explicit object delete. Bucket deletion and bucket-wide empty/delete operations are not part of the adapter.

Generation object names are deterministic:

- `postgres/<daily|weekly>/<generation-id>/<dump-file>`;
- the corresponding `.metadata.json`;
- the corresponding `.manifest.json`.

Before the first production write, the OCI host must have an Oracle-supported OCI CLI installation and must prove `oci os ns get --auth instance_principal` returns the frozen namespace. Bucket/prefix listing is also read-only prerequisite evidence. A missing CLI or 401/403 remains BLOCKED; it must never be replaced with static user keys.

Phase 10 repository support includes exact three-object upload, remote presence/size verification, deterministic generation download with dump SHA-256 validation, and 7-daily + 4-weekly retention over explicit successful generation keys only. `infra/systemd/` contains daily/weekly service/timer templates for 03:15 KST and Sunday 04:15 KST with `Persistent=true`; their original installation prerequisite was a GREEN manual production backup + isolated restore proof. Both timers were observed active on 2026-11-05. The service uses the host OCI CLI and removes its local dump/sidecars after a successful run; archived production proofs may refer to host-only paths absent from this checkout. Phase 9 local artifacts and image/checkpoint identities are not production release identities.
