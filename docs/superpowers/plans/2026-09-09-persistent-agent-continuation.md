# Persistent Agent Continuation Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist fine-grained task/subtask state and durable source checkpoints so any agent with direct access to the same checkout can resume from repository state alone after a worker switch or abrupt quota exhaustion.

**Architecture:** Keep `.agent/task.yaml` as the current contract and add `.agent/workplan.json` plus `.agent/checkpoint.json`. Extend the standard-library-only `tools/projectctl.py` with ledger validation, repository content manifests, reconciliation, `task-status`, `checkpoint`, `verify-state`, and richer `context`; executable gates and root agent instructions enforce the lifecycle.

**Tech Stack:** Python 3.13 stdlib (`json`, `hashlib`, `subprocess`, `pathlib`, `datetime`), pytest 9.1.1, existing `projectctl` CLI.

**Spec:** `docs/superpowers/specs/2026-09-09-persistent-agent-continuation-design.md`

## Global Constraints

- Do not modify `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md` or `.git/**`.
- Do not add dependencies.
- Work in the actual checkout because the user/project contract requires direct continuation in `E:\Dev\PUBG Insight`; do not substitute an isolated worktree.
- `.agent/task.yaml` remains the authoritative active task contract.
- Same-checkout agents do not require a Git remote or commit to share repository state.
- `projectctl` remains deterministic file tooling, not an agent orchestrator or task database.
- Use TDD; observe RED before each production behavior change.
- Never weaken doctor/verify/runtime gates.

---

### Task 1: Workplan validation and status model

**Files:**
- Modify: `tools/projectctl.py`
- Test: `tests/test_projectctl.py`

**Interfaces:**
- Produces: `load_workplan() -> dict[str, object]`, `validate_workplan(workplan) -> list[str]`, `workplan_sections(workplan) -> tuple[list[dict], dict | None, list[dict]]`, `cmd_task_status(args) -> int`.
- Consumes: `.agent/workplan.json` using schema version 1.

- [ ] **Step 1: Write failing tests** for valid Task1 DONE / Task2 IN_PROGRESS / Task3 PENDING rendering, duplicate IDs, invalid current pointers, and blocked-without-blocker rejection.
- [ ] **Step 2: Run the focused tests** and verify they fail because the functions/command do not exist.
- [ ] **Step 3: Implement minimal validation/status rendering** with no external YAML/JSON libraries.
- [ ] **Step 4: Re-run focused tests** and require GREEN.

### Task 2: Repository content checkpoint manifest

**Files:**
- Modify: `tools/projectctl.py`
- Test: `tests/test_projectctl.py`

**Interfaces:**
- Produces: `repository_manifest() -> dict[str, str]`, `manifest_digest(manifest) -> str`, `reconcile_checkpoint(checkpoint, current_manifest) -> Reconciliation`.
- Uses `git ls-files --cached --others --exclude-standard -z`.
- Excludes `.agent/checkpoint.json`, `.agent/handoff.md`, and `.agent/evidence/**` from the content manifest.

- [ ] **Step 1: Write failing tests** for unchanged, modified, added, and removed files and for an unborn repository where source files are untracked.
- [ ] **Step 2: Run focused tests** and verify RED.
- [ ] **Step 3: Implement deterministic SHA-256 manifest and reconciliation** returning exact added/modified/removed paths.
- [ ] **Step 4: Re-run focused tests** and require GREEN.

### Task 3: Durable checkpoint command and verify-state

**Files:**
- Modify: `tools/projectctl.py`
- Test: `tests/test_projectctl.py`

**Interfaces:**
- Produces: `.agent/checkpoint.json` schema version 1 with timestamp, current task/step, summary, evidence list, per-file manifest, aggregate digest.
- CLI: `projectctl checkpoint --summary <text> [--evidence <path> ...]`.
- CLI: `projectctl verify-state` returns 0 only when workplan/checkpoint are valid and current content matches the durable checkpoint.

- [ ] **Step 1: Write failing tests** using a temporary ROOT for checkpoint write and strict verify-state behavior.
- [ ] **Step 2: Run focused tests** and verify RED.
- [ ] **Step 3: Implement atomic checkpoint write** using a same-directory temporary file plus replace; do not write via shell.
- [ ] **Step 4: Implement `verify-state`** with clear `CHECKPOINT_MATCH`, `UNCHECKPOINTED_CHANGES`, `NO_CHECKPOINT`, and `INVALID_STATE` results.
- [ ] **Step 5: Re-run focused tests** and require GREEN.

### Task 4: Context integration and mandatory recovery behavior

**Files:**
- Modify: `tools/projectctl.py`
- Modify: `AGENTS.md`
- Modify: `README.md`
- Modify: `docs/quality/HANDOFF_PROTOCOL.md`
- Modify: `docs/quality/QUALITY_GATES.md`
- Test: `tests/test_projectctl.py`

**Interfaces:**
- `projectctl context` prints COMPLETED, CURRENT, CURRENT STEP/CHECKPOINT, UPCOMING, reconciliation status, exact uncheckpointed paths, task/handoff/evidence/Git state.
- Doctor/verify validate the presence and basic validity of the workplan/checkpoint continuation infrastructure.

- [ ] **Step 1: Write failing tests** proving context shows Task 1 complete, Task 2 current, Task 3 upcoming, and forces fresh inspection on uncheckpointed paths.
- [ ] **Step 2: Run focused tests** and verify RED.
- [ ] **Step 3: Implement context integration and gate checks** while preserving existing CP949-safe output.
- [ ] **Step 4: Update repository worker contracts** so `context` + reconciliation are mandatory before edits and matching checkpoint is mandatory before handoff.
- [ ] **Step 5: Re-run focused tests** and require GREEN.

### Task 5: Seed the actual Phase 0 ledger and checkpoint

**Files:**
- Create: `.agent/workplan.json`
- Create: `.agent/checkpoint.json`
- Modify: `.agent/handoff.md`
- Create/Modify: `.agent/evidence/2026-09-09-agent-continuation.md`

**Interfaces:**
- Ledger records already verified Phase 0 work as DONE, this continuation subsystem as DONE after gates, Docker runtime as BLOCKED on reboot, and Local Parity/final gates as PENDING.
- Checkpoint is captured only after all implementation/static tests are GREEN.

- [ ] **Step 1: Create the ledger with exact existing evidence references and current blocker.**
- [ ] **Step 2: Run all implementation/static tests.**
- [ ] **Step 3: Create a durable checkpoint from the final source state.**
- [ ] **Step 4: Run `projectctl verify-state` and require `CHECKPOINT_MATCH`.**
- [ ] **Step 5: Update handoff/evidence with exact current task and next action.**

### Task 6: Full regression verification

**Files:**
- No new production behavior unless a fresh regression identifies a defect.

- [ ] **Step 1: Run** `backend/.venv/Scripts/python.exe -m pytest -q backend/tests tests/test_projectctl.py` and require zero failures.
- [ ] **Step 2: Run Ruff and strict mypy** on backend/projectctl/tests and require GREEN.
- [ ] **Step 3: Run** `corepack pnpm install --frozen-lockfile` and confirm lock graph unchanged.
- [ ] **Step 4: Run** `python tools/projectctl.py context`, `task-status`, and `verify-state`; confirm completed/current/upcoming and `CHECKPOINT_MATCH`.
- [ ] **Step 5: Run** `python tools/projectctl.py doctor` and `verify`; only the known pre-reboot Docker daemon blocker may remain FAIL.
- [ ] **Step 6: Verify protocol, pnpm-lock, and uv-lock SHA-256 values remain unchanged and `git diff --check` passes.
