# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 24 December 2026.
**Objective:** [Phase 2.3](roadmap.md#23-advanced-worked-examples), guided intermediate answers: built, in review.

**Branch and PRs.** `main` is at `ef58a1d`; #79, #80 and #81 are merged. `feat/guided-answers` is pushed with two
commits: the offline page fix (TEST-02) and the guided answers. Check its PR and CI on GitHub. No migration.

**Uncommitted work to preserve:** none.

**Last full checks** (Linux): lint, typecheck, docs check and build passed; 232 server, 215 shared and 10 MCP tests
passed, and all 74 browser tests after the offline page fix ([TEST-02](known-issues.md)). See the
[verification log](verification-log.md#guided-intermediate-answers).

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

1. **Merge** `feat/guided-answers` when CI passes.
2. **Trends from self-ratings only** (assumed, as recommended; not confirmed): practice results show as
   right of tried and in suggestions, but do not move the *Improving* / *Slipping* trend.

## Next task

[2.2 linked formulas, plots and examples](roadmap.md#22-interactive-scientific-lectures): predict a change, then vary
one parameter and compare the result with the plot and the explanation; an example opens with its own values, and
reset leaves saved defaults alone. Start from `CalculatorRunner.tsx` and the plot block in
`apps/web/src/components/widgets/`.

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
