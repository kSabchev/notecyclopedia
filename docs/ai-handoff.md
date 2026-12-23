# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 23 December 2026.
**Objective:** finish [Phase 2.1, learning progress](roadmap.md#21-learning-progress-and-weak-topics).

**Branch and PRs.** `main` is at `744a073`. [#79](https://github.com/kSabchev/notecyclopedia/pull/79)
(docs reorganisation and Phase 2 decisions) is open with CI passing. `feat/daily-recommendations` is based
on `docs/cleanup`; it is not committed or pushed yet.

**Uncommitted work to preserve:** all of `feat/daily-recommendations`: rating attempts (migration
`0035_quiz_attempts`, applied to the local development database), *Suggested for today* on Home (three)
and Practise, *Your progress in this course* on Practise, saved questions and attempts in personal
backups, same-round attempts by the student's time zone, and `apps/web/src/lib/queryKeys.ts`.

**Last full checks** (local): lint, typecheck, build and docs check passed; 219 server tests (coverage
95.81 / 85.22 / 87.63), 202 shared (Windows, twice), 10 MCP and 71 browser tests passed. Typecheck and
lint each failed before passing; see the
[verification log](verification-log.md#progress-view-backups-of-saved-questions-and-query-keys).

## Known failures and assumptions

- [TEST-01](known-issues.md): one browser timeout under a concurrent build. The cause is unconfirmed. Monitor CI.
- Physical Android and iOS installation and offline launch are untested ([PHONE-01](known-issues.md)).
- Ambiguous unit conversions in formulas still need human review ([SCI-03](known-issues.md)).
- Per-user throttling and storage quotas are deferred until before shared hosting.
- Attempts are read one course at a time ([ADR-007](decisions.md#adr-007-record-rating-attempts-per-course));
  the progress view follows that.

## Decisions needed from the user

1. **Home order on phones.** At 360 px *Where was I* starts about 1,200 px down, below today's question
   and three suggestions. Keep it, or move *Where was I* above the suggestions on phones?
2. **One paid grading eval run** for mock exams (step 1 of
   [2.4](roadmap.md#24-personalised-exam-preparation)), roughly $0.05–0.12 per 10-question attempt.
   Not run until approved.
3. **Commit and PR** for `feat/daily-recommendations`, stacked on #79.

## Next task

Practice problem results, the remaining item of
[2.1](roadmap.md#21-learning-progress-and-weak-topics): keep each checked answer to a calculator practice
problem (calculator, course, lecture, right or wrong, time), personal like attempts, and count a
lecture's wrong answers in suggestions and progress.

**Done when:** the roadmap row's check passes; an ADR-007 addendum and migration are reviewed; a server test
with two synthetic students covers isolation and removed access; backups include the results; desktop and
360 px screens are checked.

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
