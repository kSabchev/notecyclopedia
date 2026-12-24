# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 24 December 2026.
**Objective:** past exams of every course in Exam prep.

**Branch and PRs.** `main` is at `90356b9`; #86 is merged. This work is `feat/past-exams-all-courses`; it also records
#86 as merged. Check its PR and CI on GitHub. No migration.

**Last full checks** (Linux): see the [verification log](verification-log.md#past-exams-of-every-course).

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

1. **Merge** `feat/past-exams-all-courses` when CI passes.
2. **Run three new evals** once (about $0.05): `pnpm evals --run chat-bulgarian chat-english
   mock-past`. They call Claude in ways no real
   run has tried yet.
3. **One real grading run** (about $0.03): start a mock exam with a few answers and submit it.
4. **Trends from self-ratings only** (assumed, not confirmed): practice results do not move the *Improving* /
   *Slipping* trend.
5. **What comes next.** See the [roadmap](roadmap.md#next-up).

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
