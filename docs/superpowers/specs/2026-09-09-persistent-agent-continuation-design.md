# Persistent Agent Continuation Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

## Goal

Ensure any implementation agent with direct access to the same `E:\Dev\PUBG Insight` checkout can continue work from repository state alone, even when the previous agent conversation is unavailable or quota ended mid-task.

## Required behavior

A new worker that receives only `이어서 작업` must be able to determine, without conversational memory:

1. which planned tasks are complete;
2. which task and subtask are currently active or blocked;
3. which tasks remain pending;
4. the last durable checkpoint and its verification evidence;
5. whether repository files changed after that checkpoint;
6. which changed files require fresh inspection before continuation;
7. the exact next action when it is locally executable;
8. an external blocker when continuation is not locally executable.

The worker must not infer that shared state is unavailable merely because the branch is unborn, no commit exists, or no Git remote exists. Agents running on the same computer and reading the same checkout share state through repository files.

## Architecture

Keep the existing repository-owned handoff structure and add two machine-readable JSON files under `.agent/`:

- `.agent/workplan.json`: persistent ordered task/subtask ledger.
- `.agent/checkpoint.json`: last durable checkpoint, including the active task/step, summary, verification references, and a content manifest of the checkout at checkpoint time.

JSON is used intentionally because `tools/projectctl.py` is standard-library-only and JSON can be parsed deterministically without adding a YAML dependency. Existing `.agent/task.yaml` remains the authoritative current task contract and is not replaced.

`tools/projectctl.py` gains deterministic state utilities:

- `context`: combines task contract, workplan, checkpoint, current handoff, newest evidence, Git state, and reconciliation output.
- `task-status`: validates and displays completed/current/upcoming work from the ledger.
- `checkpoint`: writes or refreshes `.agent/checkpoint.json` from the current ledger and current repository content state.
- `verify-state`: validates ledger/checkpoint schema and reports whether repository content matches the last checkpoint.

`projectctl` remains a file-based deterministic utility. It does not spawn agents, route models, schedule work, maintain a database, or replace the Execution Protocol.

## Workplan model

The ledger contains:

- schema version;
- phase/task-contract identifier;
- current task id;
- current step id;
- ordered tasks;
- ordered steps per task;
- task/step status: `pending`, `in_progress`, `blocked`, or `done`;
- acceptance/evidence references for completed work;
- blocker text for blocked work;
- exact next action where applicable.

Validation rules:

- task and step IDs are unique;
- every current id resolves;
- `done` tasks may not contain unfinished steps;
- a `pending` task may not contain `done` work after an unfinished predecessor unless explicitly represented by ordering in the ledger;
- `blocked` state requires a blocker description;
- at most one task is `in_progress`; a blocked current task is allowed;
- if a current step exists, it belongs to the current task and is not `done` unless the ledger has already advanced to the next step.

## Checkpoint model

The checkpoint stores:

- schema version;
- UTC timestamp;
- current task/step ids at checkpoint time;
- checkpoint summary;
- optional evidence paths;
- repository content manifest `{relative_path: sha256}`;
- aggregate manifest digest.

The manifest is built from `git ls-files --cached --others --exclude-standard -z`, which works for both committed and unborn repositories. It excludes volatile agent metadata that would otherwise make the checkpoint self-referential:

- `.agent/checkpoint.json`
- `.agent/handoff.md`
- `.agent/evidence/**`

It does not rely on `git diff`, because an unborn repository reports all source as untracked and content changes within an already-untracked file would otherwise be invisible.

## Reconciliation

At startup, `projectctl context` computes the current manifest and compares it with the checkpoint manifest.

Results:

- `CHECKPOINT_MATCH`: no source/content change since checkpoint.
- `UNCHECKPOINTED_CHANGES`: added, modified, or removed files exist after checkpoint. The exact paths are printed and the new worker must inspect them before continuing.
- `NO_CHECKPOINT`: ledger may exist but there is no durable checkpoint; new worker must reconstruct from current files and create one before handoff.
- `INVALID_STATE`: ledger/checkpoint consistency or schema is broken; worker must not guess.

This provides recovery when a previous worker exhausts quota after editing files but before updating handoff/checkpoint.

## Mandatory worker lifecycle

`AGENTS.md` and the quality/handoff contracts require:

1. run `python tools/projectctl.py context` before any state claim or edit;
2. read the current task contract and required docs;
3. if `UNCHECKPOINTED_CHANGES` appears, inspect every listed path plus relevant tests before resuming;
4. work only on the current ledger task/step unless the user/orchestrator changes the plan;
5. after each meaningful subtask reaches a durable verified state, update the workplan and create a checkpoint;
6. before handoff, `python tools/projectctl.py verify-state` must report a matching checkpoint;
7. update `.agent/handoff.md` and evidence with the exact current task, completed work, blocker/next action, and verification.

A low-capability worker is explicitly prohibited from restarting completed tasks, skipping the active checkpoint, inventing a new plan because no remote exists, or asking the user to reconstruct history that is present in repository state.

## Current Phase 0 bootstrap ledger

The initial ledger represents existing verified work rather than pretending the project started at the moment this subsystem was added:

1. Phase 0 specification/repository bootstrap — done.
2. Dependency lockfiles and locked build/test baseline — done.
3. Persistent agent continuation infrastructure — in progress during implementation, then done when its tests/gates pass.
4. Docker/WSL runtime and Local Fast verification — blocked until the post-`wsl.exe --install` reboot makes WSL2/Virtual Machine Platform effective.
5. Local Parity and Phase 0 final gates — pending.

After this continuation subsystem is verified, the current task advances to the Docker/WSL runtime item in blocked state with the reboot as the explicit blocker and Local Parity remains pending.

## Verification

TDD is required for:

- ledger schema/status validation;
- task ordering/current pointer rendering;
- checkpoint manifest creation;
- modified/added/removed file reconciliation;
- unborn-repository behavior;
- `context` rendering of completed/current/upcoming tasks and uncheckpointed changes;
- failure when required ledger/checkpoint state is missing or invalid;
- Windows CP949-safe console output regression;
- existing doctor/preflight/verify behavior.

The root frozen protocol file remains untouched.