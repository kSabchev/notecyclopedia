# Development handoff

Last updated 22 December 2026. Check the working tree and GitHub before resuming.

## Current state

- [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65) merged the authorization review.
  [PR #66](https://github.com/kSabchev/notecyclopedia/pull/66) merged F-01 and project standards.
- [PR #67](https://github.com/kSabchev/notecyclopedia/pull/67) merged F-02 at `d0d141d`.
- [PR #68](https://github.com/kSabchev/notecyclopedia/pull/68) merged F-03 at `3b23635`.
- [PR #69](https://github.com/kSabchev/notecyclopedia/pull/69) merged F-04 at `48884eb` with both Verify checks passing.
  The server checks the course and optional
  page before invoking Multer and again before inserting records. Updated the web client and test
  callers to use [URL parameters](development.md#file-upload-requests). Older clients must update.
- The local Compose database was stopped. After starting it, the pre-fix test observed disk writes
  for viewers, non-members and mismatched pages. All seven [upload cases](../apps/server/src/routes/upload-access.integration.test.ts)
  now pass. Server tests passed (193, zero skipped), as did workspace type checking.
  Repository lint still reports only the ignored editor settings file (ENV-01).
- Shared (184), MCP (10), build, changed-file Biome and documentation checks passed.
  The combined test command exited 1 despite reporting 57 passing browser cases. A standalone
  `pnpm --filter @nc/web exec playwright test --workers=3` confirmed 57 passes and exit 0.
- Per-user throttling and storage quotas remain deferred until before shared hosting.
- [PR #69 CI](https://github.com/kSabchev/notecyclopedia/actions/runs/50919059176) failed the calculator
  library date assertion when UTC and Sofia fell on different days. The test now formats each saved
  timestamp in the browser. The focused Playwright run passed with a UTC runner and Sofia browser.

- [PR #70](https://github.com/kSabchev/notecyclopedia/pull/70) merged the
  [student audit](phase-0-student-ux.md) and UX-01 through UX-06 fixes at `cbe958f`.
  The original first-course tests reproduced the blocked upload and viewer draft flows before the fix.
  Six visual checks passed again after moving the desktop symbols shortcut clear of the editor.
- With local test data, `pnpm --filter @nc/{shared,server,mcp} test` (one package at a time)
  passed 184, 193 and 10 tests respectively. `pnpm --filter @nc/web exec playwright test --workers=3`
  passed all 60 in one run. Default concurrency remains unverified for this change (TEST-01).
  Used Corepack and ran the test servers outside the sandbox due to the tsx startup error.
- `pnpm build`, `pnpm typecheck`, Biome on 19 changed web files, `node scripts/check-docs.mjs`
  and `git diff --check` passed. The first lint run included temporary screenshot scripts.
  After moving those outside the repository, `pnpm lint` reports only ENV-01.

## Page prerequisites

On `feat/page-prerequisites`, the reader uses the existing reference index and current course
membership to list linked titles in first-mention order. Opening a separate tab keeps the source
passage in place. All outgoing page references are treated as suggested background reading.
No migration, AI call or dependency was needed.

- The focused server test (`tsx --test src/routes/prerequisites.integration.test.ts` in apps/server)
  passed after correcting the expected source denial from 403 to the course guard's 404.
- `playwright test references.spec.ts phone-width.spec.ts --workers=1` in apps/web passed all three
  cases. Checked desktop and phone layouts, empty, pending and failed lookups, and return position.

## Step-through worked examples

The full calculator uses the existing engine to show
one output at a time with its formula, substitutions, units and any author explanation.
The results panel stays visible. Practice solutions and printable answer keys show all steps.
The walkthrough resets after invalid inputs. No spec changes, AI calls or dependencies.

- `playwright test calculators.spec.ts practice.spec.ts problem-sets.spec.ts --workers=2`
  passed five cases including quiz practice. Checked the desktop and 360 px layouts, missing input,
  recovery and dependent output recalculation. Steps are synchronous with no separate loading state.

## Combined verification

- Workspace type checking, build, changed-file Biome (11 files), documentation links and
  diff checks passed. Repository lint still reports only ENV-01.
- Package tests passed for shared (184), server (194) and MCP (10) using local test services.
- `pnpm --filter @nc/web exec playwright test --workers=3` passed all 60 browser tests
  on the first run, bringing the combined total to 448.

## Common-mistakes notes

[PR #71](https://github.com/kSabchev/notecyclopedia/pull/71) merged prerequisites and guided steps
at `618f8b6`. Local work on `feat/common-mistake-notes` adds optional owner-authored hints per
calculator output. The shared checker matches reversed signs and factors of 1,000 after grading.
The existing spec carries the notes through save, reload and JSON export. No database migration.

- Shared tests passed (185), as did the calculator integration suite (7, including denied writes
  by a course owner) and Playwright practice, calculator and problem-set checks (5, two workers).
  Inspected the desktop editor and 360 px feedback. Type checks, build and changed-file Biome
  passed. Repository lint still reports ENV-01.
- Page editors can save one common mistake and retry hint in the document. Explicit page checks
  use the existing AI request and a terminal match signal. See [ADR-005](decisions.md).
  Verified the desktop editor and 360 px portal. Local stand-ins exercise matching and ordinary
  responses, access rejection and request counts. No live evaluation of model judgment was run.
- Final package tests passed on the first run (185 shared, 197 server, 10 MCP and 61 Chromium
  with `playwright test --workers=3`). Workspace typecheck and build, Biome on 22 code files,
  documentation links and diff checks passed. Repository lint still reports only ENV-01.

## Next task

Review both common-mistake workflows before integration. Keep paid evaluations opt-in.
The next lecturer workflow in the roadmap is printable handouts.

Replace stale status as work advances. Keep the durable priorities in the [roadmap](roadmap.md).

## Session template

Use this outline to replace the current snapshot. Keep historical test runs in the linked reports.

```markdown
Last updated and current objective
Branch, commit and verified PR status
Completed work and uncommitted files to preserve
Checks run, results, retries and skipped checks
Known failures and assumptions
Decisions needed from the user
Next task, acceptance criteria and relevant files
Deferred work and links to evidence
```
