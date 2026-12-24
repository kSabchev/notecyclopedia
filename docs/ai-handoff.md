# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 24 December 2026.
**Objective:** finish the student work of [Phase 2](roadmap.md#phase-2--adaptive-and-interactive-learning): 2.2 and the
rest of 2.4, built as one batch.

**Branch and PRs.** `main` is at `2d0a520`; #82 is merged. The batch is pushed as `feat/phase-2-exams`, one commit for
each part: linked examples and predictions, mock exams, plan coverage with suggested changes, and the docs. Check its
PR and CI on GitHub.

**To use it:** run `pnpm db:migrate` (`0037_mock_exams`, `0038_plan_scope`).

**Last full checks** (Linux): all passed; see the
[verification log](verification-log.md#linked-examples-mock-exams-and-plan-changes).

## Known failures and assumptions

- [TEST-01](known-issues.md): one browser timeout under a concurrent build. The cause is unconfirmed. Monitor CI.
- A practice problem counts wrong at the first wrong step and right only when every step is right without hints
  (confirmed by the user, [ADR-007 addendum](decisions.md#adr-007-record-rating-attempts-per-course)).
- Physical Android and iOS installation and offline launch are untested ([PHONE-01](known-issues.md)).
- Ambiguous unit conversions in formulas still need human review ([SCI-03](known-issues.md)).
- Per-user throttling and storage quotas are deferred until before shared hosting.
- Attempts are read one course at a time ([ADR-007](decisions.md#adr-007-record-rating-attempts-per-course));
  the progress view follows that.

## Decisions needed from the user

1. **Merge** `feat/phase-2-exams` when CI passes.
2. **One real grading run** (about $0.03): start a mock exam with a few answers and submit it. Stand-ins cannot show how
   well real passages and calculations are graded.
3. **Past exam problems in mock exams** (chosen while building): only their lecture and your linked calculator are used,
   because past exams keep no question text. Storing the text would let them be asked as they were.
4. **Trends from self-ratings only** (assumed, as recommended; not confirmed): practice results show as
   right of tried and in suggestions, but do not move the *Improving* / *Slipping* trend.

## Next task

[2.5 engineering quality](roadmap.md#25-engineering-quality), then choose what follows Phase 2. Start with *Formulas
compiled once*: compare representative formulas across the app, Python, HTML and Excel against independent references.

**Done when:** the comparison is recorded, with any difference as a known issue.

## Deferred

- [Physical phone verification](roadmap.md#writing-and-keeping-your-notes): record device, OS, browser
  and installed app behaviour on each platform.
- [Engineering health](roadmap.md#engineering-health) items not chosen for Phase 2.5.

## Session template

Replace the snapshot above with these headings. Keep it under about 80 lines.

```markdown
Last updated and current objective
Branch, commit and verified PR status
Completed work and uncommitted files to preserve
Checks run, results, retries and skipped checks (details go to the verification log)
Known failures and assumptions
Decisions needed from the user
Next task, acceptance criteria and relevant files
Deferred work and links to evidence
```
