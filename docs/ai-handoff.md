# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 26 December 2026.
**Objective:** Phase 3, daily study. The 3.1 baseline is recorded; next is resuming at the passage (3.3).

**Branch and PRs.** Branch `feat/phase-3-daily-study` from `ab3f1c0` (#88 merged). Nothing committed, no PR, no
migration. Uncommitted, to keep: the revised Phase 3–6 plan, the
[3.1 baseline audit](audits/phase-3-daily-study-baseline.md) with its screenshots in `docs/images/phase-3-baseline/`,
and the repeatable walkthrough (`apps/web/tests/audit/`, `playwright.audit.config.ts`, `pnpm --filter @nc/web audit`).
No app code changed.

**Checks:** see the [verification log](verification-log.md#phase-3-daily-study-baseline).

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

These do not block the Phase 3 walkthrough. Paid calls require explicit approval.

1. **Repeat two evals on merged main** (about $0.03 a run): `pnpm evals --run chat-bulgarian chat-english`. The failure
   came only some of the time, so one pass says little.
2. **One real grading run** (about $0.03): start a mock exam with a few answers and submit it.
3. **Phase 4 proposal pending confirmation.** Keep *Improving* / *Slipping* based on self-ratings
   and show independent practice results separately.
4. **Walk the 3.1 journey once with a real course** (no AI needed): open a long lecture from Home, read to a hard
   passage, compare the original, try a related problem, go back, and come back later. Note where you lost your place.

## Next task

**3.3 Resume at the passage** ([P3-01](audits/phase-3-daily-study-baseline.md#p3-01--no-route-back-to-the-passage-high)).
Every route back opens the page at the top, 6.7 screens (desktop) or 12.7 (phone) above the passage. Then 3.4,
3.2, a "no text found" note on uploads, and 3.5, in the
[suggested order](audits/phase-3-daily-study-baseline.md#suggested-order).

**Done when:** the 3.3 acceptance checks in the [roadmap](roadmap.md#next-up) pass, and a rerun of
`pnpm --filter @nc/web audit` shows the *come back later* and *Back* steps at two actions or fewer.
3.1 itself stays open until the user walks the journey once with a real course. Keep SCI-03 open for a separate
focused review during Phase 3.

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
