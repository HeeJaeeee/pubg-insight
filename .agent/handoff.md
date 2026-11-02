# Share cards (task share-cards) - 2026-11-02
Status: implemented and committed (5a47ebd, 0bd5ebf, aa1ded0, 4b5cce0, 2d94225); NOT pushed, NOT deployed (needs approval). Evidence: .agent/evidence/2026-11-02-share-cards.md.
Release needs: web image rebuild (next build runs only in Docker) AND compose change (web env API_INTERNAL_URL=http://api:8000) applied on the host. After deploy: curl og: tags, real Discord/Kakao paste, click 링크 복사 / 이미지 저장.
Concurrency note: another session committed in parallel today (3553225 swept in this task's staged match page rename; 2d94225 restores page.tsx).
PRODUCTION REGRESSION (found 2026-11-02 ~14:00 KST): the other session released web 3553225, which contains share-cards parts/map/compare and only half of the match page split (MatchPage.tsx without page.tsx). Live: /players/<p>/<n>/matches/<id> -> 404 for any id; /api/og/parts -> 200 PNG; player og:image tag live. Fix = release current main web (2d94225 or later restores matches/[matchId]/page.tsx) + apply compose API_INTERNAL_URL on the host (without it every card is the fallback). Awaiting user approval.
Resume after release: patch-notes-followups / pnf-beforeafter (blocked on the next weapon patch).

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
