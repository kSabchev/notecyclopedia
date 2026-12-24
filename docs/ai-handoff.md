# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 24 December 2026.
**Objective:** finish 2.5: one meaning for formulas, packages and subject packs, engineering health, speed.

**Branch and PRs.** `main` is at `2981772`; #83 is merged. This batch is `feat/one-meaning-and-modules`. Check its PR and
CI on GitHub.

**To use it:** run `pnpm install` (the shared code is now several packages) and `pnpm db:migrate` (`0039_feature_usage`).

**Last full checks** (Linux): all passed; see the
[verification log](verification-log.md#one-meaning-for-formulas-packages-engineering-health-and-speed).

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

1. **Merge** `feat/one-meaning-and-modules` when CI passes.
2. **Run the five new evals** once (about $0.08): `pnpm evals --run chat daily hub`. They also show that the chat still
   works with its tools in their new order.
3. **One real grading run** (about $0.03): start a mock exam with a few answers and submit it.
4. **Past exam problems in mock exams:** only their lecture and your linked calculator are used, because past exams keep
   no question text. Storing the text would let them be asked as they were.
5. **Trends from self-ratings only** (assumed, not confirmed): practice results do not move the *Improving* /
   *Slipping* trend.
6. **What comes next:** Phase 2 is complete once this merges. See the [roadmap](roadmap.md#next-up).

## Next task

Agree with the user on the next phase.

**Done when:** the roadmap's *Next up* holds it, with acceptance checks.

## Deferred

- [Physical phone verification](roadmap.md#writing-and-keeping-your-notes): record device, OS, browser
  and installed app behaviour on each platform.
- [Package tests on Windows](roadmap.md#engineering-health): confirm the Docker or WSL steps once.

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
