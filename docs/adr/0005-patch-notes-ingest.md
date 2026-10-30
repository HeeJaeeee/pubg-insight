# ADR 0005: Patch-note ingest with rules-only extraction

Status: Accepted (user chat 2026-10-31: D1 "원문 규칙 추출", D2 auto-publish validated / rest to admin review, D3 weapons and attachments only; "패치노트 구현 시작해").

## Context
Users want each PUBG update summarized on the site with weapon buffs and nerfs. The summary must be free and must never show information that is not in the official text. Chrome's built-in Summarizer API was rejected: no Korean, desktop/high-spec only, runs in the visitor's browser where output cannot be verified (docs/plans/2026-10-30-patch-notes-plan.md).

## Decision
- **New external sources.**
  - Discovery: Steam `ISteamNews/GetNewsForApp` (appid 578080, `feeds=steam_community_announcements`). Titles must match `^Patch Notes - Update \d+\.\d+$`.
  - Content: the official Korean page `https://pubg.com/ko/news/{id}`. `robots.txt` allows it.
  - Fetching uses httpx with a host allowlist (`api.steampowered.com`, `pubg.com`), timeouts, a size cap, no cross-host redirects and an identifying User-Agent.
- **No generative model.** `pubg_insight.patchnotes.extract` (stdlib `html.parser`) turns the weapon region into structured changes. Every change keeps its verbatim `source_line`.
- **Completeness gate.** Any line of the weapon region the rules cannot structure (prose numbers, non-numeric changes, new-weapon sentences) is returned as `unparsed`. A note with unparsed lines is not auto-published; it waits for administrator review (D2). A page with no weapon section but weapon-looking numeric lines elsewhere is also sent to review. A renamed section is therefore never reported as "no change".
- **Copyright.** The site shows the structured changes, official section titles and a link to the official notice. It never republishes the full text. Test fixtures keep only the weapon region.
- **Storage.** Additive `app` schema tables (Alembic). Raw text is kept privately with a content hash for re-extraction when PUBG edits a note.

## Consequences
- No new dependency and no running cost.
- No free-form prose summary. Unfamiliar formats need one administrator review (weapon changes appeared in 2 of the last 6 notes).
- Buff/nerf polarity is a fixed table in DATA_DEFINITIONS. Stats outside it are shown as "조정", never guessed.
- First release that changes backend and DB together. A backend release and rollback procedure is required before deploy, with separate user approval.
