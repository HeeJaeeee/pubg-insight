# 2D replay accuracy (task replay-accuracy)
Status: PARTIAL - implemented and gated locally, NOT committed, NOT deployed.
Done: parser v3 (event clock for routes/zones, life-state route filter, 5 s gate), API `death_times` (null for legacy), cache keys carry TELEMETRY_VERSION, MIN_SERVED_TELEMETRY_VERSION=2 keeps old rows servable (re-parse only <13 days), web `playerStateAt` + 60 s interpolation gap, contract regenerated. Evidence: .agent/evidence/2026-10-31-replay-accuracy.md.
Gates: ruff clean, pure pytest pass, tsc clean, vitest 607 pass (asset-cache-policy fails on a native binding, pre-existing). DB-backed pytest not yet run (no local Postgres).
NEXT EXACT STEP: user approval for commit + backend release + web release + one-shot eager re-parse of the 80 in-retention v2 matches (enqueue_match_ingestion, deduped by job id). Then run the post-deploy SQL checks in the evidence file. DB-backed pytest was skipped by the user's choice (no Docker).
Parked: patch-notes-followups (pnf-beforeafter blocked on a new weapon patch); user action pending: approve 42.3 in /admin/patch-notes.
