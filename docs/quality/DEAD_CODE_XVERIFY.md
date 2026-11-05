# Dead-code cross-verification (2026-10-08)

Historical audit: file/reference counts, 593 tests and build identity below apply to this October 8 change. They are not a current reachability scan or permission for further deletion. See [current status](../CURRENT_STATUS.md) and [available history](../CHANGELOG.md) for later work.

Question: which source can be deleted because nothing needs it? Three independent checks:

1. **Production reachability** (import graph from `src/app`, `proxy.ts`, `i18n.ts`): 65 of 294 `src` files are unreachable.
2. **Repo-wide references** for each of those (tests, stories, Storybook/Playwright configs, `tools/projectctl.py`, scripts): 37 of the 65 are referenced; the rest are children of referenced barrels.
3. **Strict orphan check** (graph entries = app + tests + stories + `.storybook` + scripts + root configs, incl. CSS `@import`): only **7** files are orphans.

Result per group:

| Group | Verdict | Why |
|---|---|---|
| `v2/lab/fixtures/platformSelect.module.css` | **Deleted** | 0 bytes, no importer (live copy is `v2/shell/platformSelect.module.css`) |
| `ui/tokens.css`, `ui/typography.css` | Keep (live) | `@import`-ed by `ui/global.css`; the script's TS-only graph missed CSS imports |
| `auth/hibp.ts`, `auth/password-policy.ts`, `auth/migrate.ts` | Keep | Required by `projectctl verify-security`/auth gates and tests; runtime uses Better Auth's `haveIBeenPwned` plugin + `minPasswordLength: 15`, so these are policy/gate artefacts |
| `types/pg.d.ts`, `types/typescript-5.9-web-platform.d.ts` | Keep | Ambient declarations (no imports by design); ADR 0001 |
| `src/stories/*` (3) and `ui/**` legacy components (about 55 files) | Keep for now | Not reachable from production, but they are the subject of ~35 vitest contracts and of the Storybook visual/motion suites that `projectctl` verify gates require (`tests/visual/*`, `playwright.visual.config.ts`). Deleting them means retiring those gates, which the protocol only allows through an ADR/Exception |

Build proof that the deletion changes nothing at runtime: `next build` before and after yields an identical `.next/static/chunks` file list (0 differences; names are content hashes). tsc 0, vitest 593/593.

To remove the legacy UI later: write an Exception/ADR retiring the Storybook visual gates and the ~35 legacy contracts first, then delete `src/ui/{product,statistics,account,auth,compositions,navigation,primitives}`, `src/stories`, `stories/`, `.storybook/`, `tests/visual`, `tests/motion-review`, and the storybook devDependencies together.
