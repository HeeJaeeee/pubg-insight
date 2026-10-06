# PUBG Insight Handoff Protocol

Every worker switch uses repository state and fresh evidence, not conversational memory.

## Before handoff
1. Stop new implementation changes.
2. Ensure every meaningful completed/current/upcoming task and subtask is represented in `.agent/workplan.json`.
3. Run applicable fresh gates.
4. Create/update the durable `.agent/checkpoint.json` with `python tools/projectctl.py checkpoint --summary "<durable result>"` and evidence references when available.
5. Run `python tools/projectctl.py verify-state` and require `CHECKPOINT_MATCH`.
6. Record actual `git status` and branch.
7. Update `.agent/handoff.md`.
8. Describe uncommitted changes, exact next step, blocker, and files not to touch.

## New worker read order
0. Run `python tools/projectctl.py context` and read the complete output. If it fails, STOP and report BLOCKED rather than reconstructing state from memory or Git remote assumptions.
1. Read `AGENTS.md`.
2. Read `.agent/task.yaml`, `.agent/workplan.json`, and `.agent/checkpoint.json`.
3. If context reports `UNCHECKPOINTED_CHANGES`, inspect every listed added/modified/removed path and relevant tests before editing.
4. Read task `required_docs`.
5. Inspect `git status`, recent `git log`, current source/diff, and relevant tests.
6. Run a fresh baseline.
7. Resume only the current ledger task/step. Do not restart DONE tasks.
8. If new work is discovered, record the new subtask in `.agent/workplan.json` before implementing it.
9. Continue the current executable step; do not stop after a summary unless a real blocker exists.
10. At each durable verified subtask boundary, update the ledger and checkpoint.

Agents on the same computer with direct access to the same checkout do not require a Git remote to share task/handoff/evidence state. Repository state is the transport and Source of Truth.

If a previous worker terminates before checkpointing, the checkpoint may be stale but the source changes remain observable through manifest reconciliation. The incoming worker must treat `UNCHECKPOINTED_CHANGES` as mandatory recovery evidence, inspect those paths, determine which acceptance criteria actually passed, then update the ledger/checkpoint. Conversation history is never required for that recovery.

## Mandatory handoff fields
```text
STATUS
TASK
BASELINE
CHANGED FILES
IMPLEMENTED
NOT IMPLEMENTED
TESTS RUN
VISUAL QA
AUTH/SECURITY QA
KNOWN ISSUES
CURRENT HYPOTHESIS
NEXT EXACT STEP
FILES NOT TO TOUCH
FRESH EVIDENCE
```

`DONE` is valid only when all applicable gates are freshly GREEN. Previous-worker claims are not evidence.
