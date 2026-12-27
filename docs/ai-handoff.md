# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 27 December 2026.
**Objective:** Phase 3, daily study. 3.3, 3.4 and pnpm 12 are merged; 3.2 and the *No text found* note are done
locally.

**Branch and PRs.** `main` is at `05f769e` (#92 merged). Branch `feat/home-continue` holds 3.2 and the upload note,
uncommitted. No migration; uploads gain a computed `noText` field.

**Checks:** see the [verification log](verification-log.md#homes-next-action-32-and-uploads-without-text). The paid
checks the user approved ran once and passed (about $0.033).

## Known failures and assumptions

- [TEST-01](known-issues.md): browser timeouts under a loaded machine. The cause is unconfirmed. Monitor CI.
- [TEST-03](known-issues.md): `contract` and `files` server tests can time out together (shared job queue).
- The reading place is the heading under 35% of the window, kept after 3 s of the student's own scrolling.
- Continue is the page opened last, with or without a reading place; pages only edited do not count.
- A practice problem counts wrong at the first wrong step and right only when every step is right without hints
  (confirmed by the user, [ADR-007 addendum](decisions.md#adr-007-record-rating-attempts-per-course)).
- Physical Android and iOS installation and offline launch are untested ([PHONE-01](known-issues.md)).
- Ambiguous unit conversions in formulas still need human review ([SCI-03](known-issues.md)).
- Per-user throttling and storage quotas are deferred until before shared hosting.
- `pnpm audit` reports 24 dependency advisories (5 critical), among them `hono` under the MCP SDK. Not yet assessed.

## Decisions needed from the user

Paid calls require explicit approval.

1. **Phase 4 proposal pending confirmation.** Keep *Improving* / *Slipping* based on self-ratings
   and show independent practice results separately.
2. **Walk the 3.1 journey once with a real course** (no AI needed): open a long lecture from Home, read to a hard
   passage, compare the original, try a related problem, go back, and come back later. Note where you lost your place.
3. **Dependency advisories:** whether to look into the `pnpm audit` findings before Phase 3 continues.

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
