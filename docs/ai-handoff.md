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

1. **Rating history for 2.1.** `quiz_questions` keeps only the current `rating`, `got_count` and
   `confirmed_at`. Recurring mistakes and progress over time need an attempts table. Decide whether
   it is included in personal backups (never in course packs) and what happens when a member leaves.
   Record the answer as an ADR.
2. **Daily recommendations** stay something the student opens, not a reminder
   (see [Dropped](roadmap.md#dropped)). Confirm before 2.1's second deliverable.
3. **Grading timed mock exams (2.4).** Saved questions are self-rated and past exam problems store no
   answers. Choose calculator-checked problems plus labelled self-ratings, or paid AI grading.

## Next task

Audit the data available for learning progress. Trace one saved question from
`apps/server/src/services/study/lecture-quiz.ts` through `QuizRound.tsx` to `Practice.tsx`.
Check what survives a second rating and whether calculator practice stores comparable evidence.

**Done when:** a short report in `docs/` lists each record, who can read it and what it can establish;
it is repeated with two synthetic students and after course access is removed; gaps are listed before
any schema change is proposed.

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
