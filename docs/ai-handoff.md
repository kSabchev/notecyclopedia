# Development handoff

Last updated 21 December 2026. Check the working tree and GitHub before resuming.

## Current state

- Branch `fix/ai-visibility-and-project-standards` adds [project standards](../README.md#documentation), a decision template,
  [known issues](known-issues.md) and link checks for both root guidance files. Review these separately
  from the server fix.

- Local main started at `f625e7e` (PR #64). PRs #60–64 were confirmed merged. [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65)
  was open at the last status check. Its [authorization review](phase-0-authorization-review.md) is copied
  here unchanged. Preserve that historical assessment and track remediation here.
- **F-01 implemented in `3b0b661`, pending integration.** See the
  [regression file](../apps/server/src/routes/ai-visibility.integration.test.ts). Hidden pages and their
  attachments are excluded from new AI sources. Explicit hidden selections return 403. Saved history remains.
- All seven focused cases passed. The [local baseline](phase-0-local-baseline.md) records the full results,
  Windows tooling workaround, existing lint issue and Playwright timing failures. Browser cases passed across
  retries. A clean default browser run and coverage gates remain unverified.

## Next task

**F-02 · Isolate personal calculator metadata in global search.** Start in
[search.ts](../apps/server/src/routes/search.ts). Reproduce with two members of one course, each owning
a calculator with a matching name. Assert that each user sees their own result and neither the other
member's ID nor name. Preserve personal and course filters. Run the focused test before and after the fix.

## Queue

1. **F-03** Check the sender's current course membership when sharing a retained plan. Test removal and
   continued access for authorised members.
2. **F-04** Check upload authorisation before disk writes. Verify rejection leaves no files and permitted
   uploads still work.
3. **Runtime and visual audit** Walk the [student journeys](phase-0-baseline-audit.md) on desktop and at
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
