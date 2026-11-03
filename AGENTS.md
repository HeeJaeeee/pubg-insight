# PUBG Insight Agent Contract

This repository is governed by `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md` and the current `.agent/task.yaml`.

## Mandatory continuation bootstrap
Every AI/worker that can access this same checkout MUST run this command immediately after opening the repository and before making any project-status claim, editing files, asking the user to restate prior progress, or concluding that shared agent state is unavailable:

```text
python tools/projectctl.py context
```

If `context` returns non-zero, STOP and report the repository continuation state as BLOCKED. Do not reconstruct progress from conversational memory, README prose, model memory, or guesses.

Repository files in this same checkout are the cross-agent Source of Truth. A Git remote is **not required** for different agent programs on the same computer when they can directly access this checkout. Never infer that progress cannot be shared merely because the branch is unborn, no commits exist, or `git remote -v` is empty.

The `.agent/` directory may be hidden by some file explorers. That is not permission to skip it. `projectctl context` is the mandatory discovery path for `.agent/task.yaml`, `.agent/workplan.json`, `.agent/checkpoint.json`, `.agent/handoff.md`, latest evidence, and actual Git/source state.

`.agent/workplan.json` is the persistent ordered task/subtask ledger. `.agent/checkpoint.json` is the last durable source-state checkpoint. DONE work in the ledger MUST NOT be restarted unless fresh evidence proves it is invalid. The current task/step MUST be resumed from the ledger rather than reconstructed from conversation history.

If `context` reports `UNCHECKPOINTED_CHANGES`, the incoming worker MUST inspect every listed added/modified/removed path and the relevant tests before editing or changing task status. This is the recovery path for a previous worker whose quota/process ended after file changes but before handoff.

If the active handoff is `PARTIAL` and its current ledger step / `NEXT EXACT STEP` is executable in this checkout, the worker MUST continue that work after the required fresh reads/baseline. Merely summarizing the repository, suggesting a remote, or asking the user what to do next is not a valid handoff continuation unless a real contract/external blocker prevents execution.

## Persistent task/checkpoint discipline
- Every meaningful task and subtask that affects implementation, verification, investigation, or a planned next step MUST exist in `.agent/workplan.json`. If new work is discovered, record it in the ledger before implementing it.
- Exactly one current task/step is the continuation target. Do not silently work on a different pending task.
- When the active task defines phase-specific contract/progress files in `.agent/task.yaml` `required_docs`, those files are part of the persistent continuation state, not optional prose. Update the phase progress file at every durable subtask boundary before checkpointing, and update the phase contract before implementation whenever a new evidence-backed product/design decision changes the contract.
- For Phase 18 specifically, `docs/design/P18_UI_UX_CONTRACT.md` is binding and `docs/design/P18_PROGRESS.md` MUST stay synchronized with `.agent/workplan.json` and `.agent/handoff.md` after every durable P18 step.
- When a subtask reaches a durable verified result, update its ledger status/evidence, advance the current pointer, update required phase progress/handoff files, and create a fresh checkpoint with `python tools/projectctl.py checkpoint --summary "<durable result>"` (add `--evidence <path>` for each supporting evidence file when available).
- Before any worker handoff, `python tools/projectctl.py verify-state` MUST report `CHECKPOINT_MATCH`. A handoff with uncheckpointed source changes is incomplete.
- If quota/process termination prevents a final checkpoint, the next worker MUST recover from `UNCHECKPOINTED_CHANGES`; it must not assume the stale checkpoint or stale prose is the latest implementation state.

## Required order for every worker
1. Run `python tools/projectctl.py context` and read its complete output.
2. Read `AGENTS.md`.
3. Read `.agent/task.yaml`, `.agent/workplan.json`, and `.agent/checkpoint.json`.
4. Read all `required_docs` listed by the task.
5. If context reports uncheckpointed paths, inspect every listed path and relevant tests first.
6. Inspect actual `git status`, recent `git log`, current diff/source, and tests.
7. Run a fresh baseline before changing implementation.
8. Work only on the current ledger task/step; record newly discovered subtask work before implementing it.
9. Run applicable executable gates.
10. Update the ledger and create a durable checkpoint after each verified subtask boundary.
11. Run `python tools/projectctl.py verify-state` and require `CHECKPOINT_MATCH` before handoff.
12. Update `.agent/handoff.md` with fresh evidence before handoff.

## Invariants
- Do not infer state from previous workers' prose.
- Do not reset, revert, clean, or overwrite unrelated user changes.
- Do not weaken tests, verifiers, security, accessibility, visual, or performance gates to obtain GREEN.
- Do not introduce dependencies unless the active task explicitly allows it.
- Do not change architecture, data definitions, UI language, motion language, or protocol without the required ADR/Exception path.
- Do not create generic dashboard placeholders. UI work starts at production-quality visual language.
- Astryx direct imports belong in the project UI boundary; Motion direct imports belong in the project motion boundary.
- Product REST types originate from FastAPI/Pydantic OpenAPI generation, not hand-written duplicate frontend interfaces.
- PostgreSQL ownership remains split: Better Auth owns `auth`; FastAPI/Alembic owns `app`.
- Local Fast, Local Parity, and OCI Production run the same application code and PostgreSQL/Redis majors.
- Do not add decorative small boxes (tags, pills, badges) that only restate a title or visible filter, or helper sentences that explain a control. See `docs/adr/0004-ai-tell-polish.md` "Recurring tells".
- Fresh verification evidence is mandatory before any completion claim.

## Standard command entrypoint
Use `python tools/projectctl.py <command>` for repository quality gates once available. Do not invent ad-hoc replacement procedures when the Execution Protocol already defines an Exception path.
