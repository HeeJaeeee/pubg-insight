# 2D replay accuracy (task replay-accuracy)
Status: DONE and live. Commit 38f1e958 on main; backend + web deployed; 80/80 recent v2 matches re-parsed to v3. Acceptance numbers in .agent/evidence/2026-10-31-replay-accuracy.md.
Known limits: matches older than ~13 days (95% of v2) keep v2 routes (re-deploy flights still draw as a fast line; gaps over 60 s no longer slide). DB-backed pytest (7 tests incl. 2 new) never ran - no Docker; run them when Postgres is available.
Resume: patch-notes-followups / pnf-beforeafter (blocked on the next weapon patch). User action pending: approve 42.3 in /admin/patch-notes.

Demo repair: web 01d413eb live (demo replay dies at first death, revives ~542 s). Backend stays 38f1e958.

replay-verify: web c1b70703 live (living-player gaps interpolated). DB tests green on a throwaway Postgres.

patch-notes-by-weapon: UI done and committed, awaiting web release approval. Replay maps: Deston verified; Paramo/Haven/event modes unverifiable (no matches in retention).

patch-notes-by-weapon: web 7c626990 live (per-weapon cards with arrows).

home-demo-unify: web 109a42fe live (user confirmed smooth slide switch). Note: the built-in browser pane renders no frames when hidden, so timing/animation checks there are unreliable.

map-hotdrop: backend + web 64e08941 live (/maps/<slug>, /api/v1/maps). Open: weapon icons missing for some weapons in the map table; Paramo/Karakin thin.

home-polish-3: web 25538c23 live (notices in top bar, strip gaps, map subtitle, RPD/JS9/Stun Gun icon fallback). Strip gap and mobile menu width not visually checked.
