# Development handoff

Last updated 21 December 2026. Check the working tree and GitHub before resuming.

## Current state

- [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65) merged the authorization review.
  [PR #66](https://github.com/kSabchev/notecyclopedia/pull/66) merged F-01 and project standards.
  Local main was updated to `9ad8f6b`. See the [baseline](phase-0-local-baseline.md) for prior results.
- **F-02 on `fix/calculator-metadata-isolation`, pending integration.** [Search](../apps/server/src/routes/search.ts) requires ownership
  for both course-tagged and untagged calculators. The course membership filter remains in place.
  Before the fix, the [search regression](../apps/server/src/routes/search.integration.test.ts)
  showed that a course owner and viewer each received the other's calculator name and ID.
  Removing a member clears course tags, so the former member retains both personal results.
- All three cases passed after the change in `pnpm --filter @nc/server test` (179 passed, zero skipped).
  Workspace type checking and Biome on both changed TypeScript files passed.
- F-02 verification with `pnpm test` passed shared (184), server (179) and MCP (10).
  Playwright passed 31/57 initially, then 25/26 with `--last-failed --workers=2 --timeout=90000`.
  The remaining recent-pages case passed alone with one worker and default timeouts (TEST-01).
  Build and documentation links passed. Lint still flags only the ignored editor settings (ENV-01).

## Next task

**F-03 · Plan sharing after membership removal.** Reproduce sharing a retained plan after the sender
loses membership. Require current membership for both participants and verify denied sharing creates
no copy. Keep authorised sharing working. See the [review](phase-0-authorization-review.md).

## Queue

1. **F-04** Check upload authorisation before disk writes. Verify rejection leaves no files and permitted
   uploads still work.
2. **Runtime and visual audit** Walk the [student journeys](phase-0-baseline-audit.md) on desktop and at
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
