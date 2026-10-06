# PUBG Insight

PUBG detailed record, match, weapon, and attachment analytics service.

## AI/Agent continuation — mandatory first action
Any AI/implementation agent that opens this checkout MUST run the following command before making a status claim or changing files:

```text
python tools/projectctl.py context
```

Do not infer that this is a fresh/unshared project from an unborn branch, missing commits, or an empty Git remote. Agents on the same computer with direct access to this checkout share progress through repository-owned `.agent/task.yaml`, `.agent/workplan.json`, `.agent/checkpoint.json`, `.agent/handoff.md`, `.agent/evidence/`, Source of Truth docs, source, and tests. Mutable progress is authoritative there, not in this README.

`workplan.json` records DONE / current / upcoming tasks and subtasks. `checkpoint.json` records the last durable repository content state. If `context` reports `UNCHECKPOINTED_CHANGES`, inspect every listed path before continuing; this is how a new worker recovers when the previous worker ended before writing a handoff. If the current ledger step is executable, continue it instead of stopping after a repository summary.

## Current repository phase
**Phase 25 — Match Detail and Player-to-Match Journey Completion — DONE**

Phase 21 remains the current production runtime baseline, but its successful deployment/rollback evidence is not treated as proof of whole-product completeness. P22 established the 62-row current-build baseline. P23 completed shared Account/Auth shell recovery and P24 completed Search/Player Overview recovery. P25 now completes the canonical refresh-safe Match Detail layer and Match-to-used-Weapon continuity with current production-build browser evidence. The current matrix is 43 COMPLETE / 18 PARTIAL / 1 MISSING / 0 LEGACY / 0 UNASSESSED, leaving 19 non-COMPLETE rows. P26 is the next planned phase and is not issued by P25 completion.

The repository is governed by:
1. `docs/PRODUCT.md`
2. `docs/PRODUCT_COMPLETENESS_RECOVERY.md`
3. `docs/quality/PRODUCT_COMPLETENESS_MATRIX.md`
4. current versioned protocol at legacy path `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md` (embedded current version: v1.1)
5. accepted ADRs under `docs/adr/`
6. architecture/data/API/design contracts
7. current `.agent/task.yaml`

The mandatory recovery sequence is P22–P31. P29 must prove every completeness-matrix row COMPLETE before production promotion is allowed. P30 may deploy but may not declare the product final. Only P31, after rerunning the complete matrix against the live production origin, may declare `FINAL / PRODUCT-COMPLETE / TERMINAL`.

See `docs/ROADMAP.md` for phase status and `docs/PRODUCT_COMPLETENESS_RECOVERY.md` for the detailed P22–P31 roadmap.

## Standard commands
```text
python tools/projectctl.py context
python tools/projectctl.py task-status
python tools/projectctl.py verify-state
python tools/projectctl.py doctor
python tools/projectctl.py preflight
python tools/projectctl.py verify
```

When invoking the JavaScript package manager on this host, use `corepack pnpm ...`; `projectctl doctor` verifies pnpm 10.18.0 is running under the frozen Node 24.14.0 runtime.

## Environment modes
- Local Fast: host Next/FastAPI + Docker PostgreSQL/Redis/Mailpit.
- Local Parity: production images/topology with local Apache-compatible routing.
- OCI Production: host Apache2 + private/loopback app containers + PostgreSQL/Redis/RQ.

The same application code and PostgreSQL/Redis major versions are used across environments.

## Current phase status
Do not copy mutable blocker/progress lists into this README. Run `python tools/projectctl.py context`; its workplan/checkpoint reconciliation plus `.agent/handoff.md` and latest evidence are the authoritative continuation state. Before handing work to another agent, `python tools/projectctl.py verify-state` must report `CHECKPOINT_MATCH`. Required failures remain gate failures and are never reasons to weaken `projectctl doctor`.

## Product implementation rule
UI/UX and interaction quality are first-class. Do not create a temporary generic dashboard to replace later. The first real product UI begins from the approved design/motion contracts in Phase 2.
