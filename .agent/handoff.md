# Patch notes (implementation done locally, deploy pending approval)
Status: PARTIAL
Backend: extractor, source, sync service, Alembic 20261031_0009, API (public + admin review/approve), CLI sync; tests 20/20 targeted, ops 105/105. Full backend pytest hangs locally (needs Postgres/Redis), not a regression signal.
Web: /patch-notes, /admin/patch-notes, home strip, nav link, sitemap; tsc 0, vitest 601/601.
Release: infra/release/backend-release.sh + patchnotes systemd timer. Order: backend release (migrate 0009) -> web release -> install timer -> run sync once.
NEXT EXACT STEP: ask user to approve backend+DB deploy.
