# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 23 December 2026.
**Objective:** finish [Phase 2.1](roadmap.md#21-learning-progress-and-weak-topics) with practice problem results.

**Branch and PRs.** `main` is at `6e88d7b`; #79 and #80 are merged. `feat/practice-results` is based on
`main` and not committed or pushed yet.

**Uncommitted work to preserve:** all of `feat/practice-results`, including migration
`0036_practice_results` (applied to the local development database).

**Last full checks** (local): lint, typecheck and docs check passed; 232 server tests (coverage 95.84 /
85.94 / 87.60), 202 shared (Windows), 10 MCP and 72 browser tests passed. See the
[verification log](verification-log.md#practice-problem-results).

## Known failures and assumptions

- [TEST-01](known-issues.md): one browser timeout under a concurrent build. The cause is unconfirmed. Monitor CI.
- Physical Android and iOS installation and offline launch are untested ([PHONE-01](known-issues.md)).
- Ambiguous unit conversions in formulas still need human review ([SCI-03](known-issues.md)).
- Per-user throttling and storage quotas are deferred until before shared hosting.
- Attempts are read one course at a time ([ADR-007](decisions.md#adr-007-record-rating-attempts-per-course));
  the progress view follows that.

## Decisions needed from the user

1. **Commit and PR** for `feat/practice-results`.
2. **Trends from self-ratings only** (assumed, as recommended; not confirmed): practice results show as
   right of tried and in suggestions, but do not move the *Improving* / *Slipping* trend.
3. **First check only** (chosen while building): a problem counts once, and not after the solution is shown.

## Next task

[2.3 guided intermediate answers](roadmap.md#23-advanced-worked-examples): progressive hints, checking
intermediate values with the existing engines, and keeping a wrong intermediate answer as a practice result
(`apps/server/src/services/study/practice-results.ts`).

**Done when:** the roadmap row's check passes; no AI; desktop and 360 px screens are checked.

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
