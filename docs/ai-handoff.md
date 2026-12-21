# Development handoff

Last updated 22 December 2026. Check the working tree and GitHub before resuming.

## Current state

- [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65) merged the authorization review.
  [PR #66](https://github.com/kSabchev/notecyclopedia/pull/66) merged F-01 and project standards.
- [PR #67](https://github.com/kSabchev/notecyclopedia/pull/67) merged F-02 at `d0d141d`.
- [PR #68](https://github.com/kSabchev/notecyclopedia/pull/68) merged F-03 at `3b23635`.
- **F-04 on `fix/upload-authorization`, pending integration.** The server checks the course and optional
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

## Next task

**Runtime and visual audit.** Walk the [student journeys](phase-0-baseline-audit.md) on desktop and at
360 px using synthetic data. Record reproducible issues before changing the interface.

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
