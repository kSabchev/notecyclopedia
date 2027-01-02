# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 2 January 2027.
**Objective:** Phase 3, daily study. 3.2 to 3.5 are done; SCI-03 merged (#95).

**Branch and PRs.** `main` is at `81d2360`. Branch `perf/home-requests` holds 3.5: Home asks only for the pages and
uploads it shows, a new journey audit (`apps/web/tests/audit/home-requests.spec.ts`) and the docs, uncommitted.

**Checks:** see the [verification log](verification-log.md#35-home-requests).

## Known failures and assumptions

- [TEST-01](known-issues.md): browser timeouts under load; today every full run but one failed 1 to 4, on `main` too.
- [TEST-03](known-issues.md): `contract` and `files` server tests can time out together (shared job queue).
- A saved formula with `%` followed by `+` or `-` now gives another value; the automatic checks flag it
  ([ADR-010 addendum](decisions.md#adr-010-one-meaning-for-a-formula)). None of the user's calculators has one.
- The local database container keeps stopping; start it with `pnpm db:up` before server tests.
- The reading place is the heading under 35% of the window, kept after 3 s of the student's own scrolling.
- A practice problem counts wrong at the first wrong step and right only when every step is right without hints
  (confirmed by the user, [ADR-007 addendum](decisions.md#adr-007-record-rating-attempts-per-course)).
- Physical Android and iOS installation and offline launch are untested ([PHONE-01](known-issues.md)).
- 278 of 356 formulas in the user's calculators are not unit-checked, mostly values without a unit
  ([roadmap](roadmap.md) Phase 5).
- Per-user throttling and storage quotas are deferred until before shared hosting.

## Decisions needed from the user

Paid calls require explicit approval.

1. **Phase 4 proposal pending confirmation.** Keep *Improving* / *Slipping* based on self-ratings
   and show independent practice results separately.
2. **Walk the 3.1 journey once with a real course** (no AI needed), noting where you lost your place.

## Next task

**Repeat 3.1 after the Phase 3 changes** ([roadmap](roadmap.md#next-up)). Run `pnpm --filter @nc/web audit` and compare
with the [baseline](audits/phase-3-daily-study-baseline.md): actions, scrolling, requests and waits per step.

**Done when:** the before and after results and any remaining barriers are in the verification log, and the
[student journey](product-principles.md#student-journey) says whether Phase 3 needs more work.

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
