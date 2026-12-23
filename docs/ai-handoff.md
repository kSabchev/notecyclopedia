# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 23 December 2026.
**Objective:** start [Phase 2.1, learning progress](roadmap.md#21-learning-progress-and-weak-topics).

**Branch and PRs.** `main` is at `744a073`, after [#78](https://github.com/kSabchev/notecyclopedia/pull/78)
(Phase 2 plan). Phase 1 merged in [#77](https://github.com/kSabchev/notecyclopedia/pull/77);
[CI run 299](https://github.com/kSabchev/notecyclopedia/actions/runs/51330531873) passed on its head `cc2bcda`.
`docs/cleanup` reorganises the docs: future-only roadmap, open-only known issues, audits in `docs/audits/`,
this snapshot and the [verification log](verification-log.md), a rewritten `AGENTS.md`. Check its PR status.

**Uncommitted work to preserve:** none on `main`.

**Last full checks** (local, Phase 1): 202 shared, 200 server, 10 MCP and 70 browser tests passed;
lint, typecheck, build, documentation links and diff checks passed. Details are in the
[verification log](verification-log.md#phase-1-verification-and-presentation).

## Known failures and assumptions

- [TEST-01](known-issues.md): one browser timeout under a concurrent build. The cause is unconfirmed. Monitor CI.
- Physical Android and iOS installation and offline launch are untested ([PHONE-01](known-issues.md)).
- Ambiguous unit conversions in formulas still need human review ([SCI-03](known-issues.md)).
- Per-user throttling and storage quotas are deferred until before shared hosting.

## Decisions needed from the user

None open. Decided on 23 December 2026:

1. **Record rating attempts, per course**
   ([ADR-007](decisions.md#adr-007-record-rating-attempts-per-course)). Read as: each attempt stores
   its course and history is shown one course at a time; cross-course views come later.
2. **Daily recommendations appear on Home and Practise** when the student opens them, never as a
   reminder ([Dropped](roadmap.md#dropped)).
3. **Timed mock exams are graded by AI on submit** (2.4), planned in the
   [roadmap](roadmap.md#24-personalised-exam-preparation) and
   [ADR-008](decisions.md#adr-008-grade-mock-exams-with-ai-on-submit) (proposed).

## Next task

Rating attempts, the first deliverable of [2.1](roadmap.md#21-learning-progress-and-weak-topics).

1. Add `quiz_attempts` (user, course, saved question with cascade delete, rating, time) with
   `pnpm db:generate`, and an index on user and course.
2. Write a row wherever a rating is confirmed in `apps/server/src/services/study/lecture-quiz.ts`,
   in the same transaction; none when a rating is cleared.
3. Include attempts in personal backups (export, import, preview count); exclude them from course packs.
4. Filter them by current membership in every read.

**Done when:** a server test with two synthetic students shows each rating adds one attempt with the
right course, clearing adds none, a classmate and a removed member see none, a pack has none and a
backup round trip keeps them; typecheck, coverage floors and `pnpm docs:check` pass. Then build
progress and recommendations on top.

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
