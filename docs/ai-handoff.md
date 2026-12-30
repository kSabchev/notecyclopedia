# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 30 December 2026.
**Objective:** Phase 3, daily study. Dependencies are updated and merged (#94); the SCI-03 review is done locally.

**Branch and PRs.** `main` is at `80514c2`. Branch `feat/sci-03-conversions` holds the conversion check, its tests,
the [SCI-03 review](audits/sci-03-unit-conversion-review.md) and the docs, uncommitted.

**Checks:** see the [verification log](verification-log.md#sci-03-written-out-unit-conversions).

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

**3.5 Measure Home requests** ([roadmap](roadmap.md#next-up)). Home made 11 and 12 API requests on the two visits of the
walkthrough. Count them on a larger library, compare cold and warm visits over five runs, and keep only bounded
requests that do not slow the journey or cut full lists.

**Done when:** the 3.5 checks in the roadmap pass, with request counts, bytes and median time recorded.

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
