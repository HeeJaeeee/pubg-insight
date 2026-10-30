# Patch notes implementation (in progress)
Status: PARTIAL
Web 8cf1517 live (replay-slide arrows aligned to map, live-checked).
Done: ADR-0005, DATA_DEFINITIONS patch-note section, rules-only extractor backend/src/pubg_insight/patchnotes/extract.py with golden fixtures + tests (5/5, mypy strict, ruff).
NEXT EXACT STEP: pn-backend - fetch module (Steam discovery, pubg.com/ko fetch, host allowlist, size cap), Alembic 0009 app.patch_notes + app.patch_note_changes, repository, RQ periodic job, GET /api/v1/patch-notes, admin review endpoint.
Backend/DB deploy NOT approved yet: write backend release + rollback procedure and ask.
