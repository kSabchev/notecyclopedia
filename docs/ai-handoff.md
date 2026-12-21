# Development handoff

Last updated 21 December 2026. Check the working tree and GitHub before resuming.

## Current state

- [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65) merged the authorization review.
  [PR #66](https://github.com/kSabchev/notecyclopedia/pull/66) merged F-01 and project standards.
- [PR #67](https://github.com/kSabchev/notecyclopedia/pull/67) merged F-02 at `d0d141d`.
- **F-03 on `fix/study-plan-membership`, pending integration.** Before the fix a removed sender could
  create a pending copy (201) and read revision estimates (200). Both now return 404. Exports
  omit the live course name and personal edits resolve only links saved in the retained plan.
  Rejoining restores sharing and estimates. Existing copies sent before removal are unchanged.
- All five [regression cases](../apps/server/src/routes/plan-membership.integration.test.ts)
  passed in the full server suite (185 passed, none skipped). Type checking and changed-file Biome
  passed. Repository lint still flags only the ignored editor settings (ENV-01).
- Shared (184), MCP (10), build and documentation checks passed. Playwright passed 52/57 with
  three workers. All five retries passed with `--last-failed --workers=1 --timeout=90000` (TEST-01).

## Next task

**F-04 · Upload authorisation.** Check editor access before disk writes. Verify rejection leaves no
files and permitted uploads still work. See the [review](phase-0-authorization-review.md).

## Queue

1. **Runtime and visual audit** Walk the [student journeys](phase-0-baseline-audit.md) on desktop and at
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
