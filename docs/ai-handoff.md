# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 27 December 2026.
**Objective:** Phase 3, daily study. 3.3 and pnpm 12 are merged; 3.4 (the lecture's tools) is done locally.

**Branch and PRs.** `main` is at `16afb96` (#90 and #91 merged). Branch `feat/lecture-tools-in-reach` holds 3.4,
uncommitted, web only, no migration. pnpm 12.31.0 is required since #91.

**Checks:** see the [verification log](verification-log.md#the-lectures-tools-34). The browser suite times out on a
loaded machine, on `main` too ([TEST-01](known-issues.md)).

## Known failures and assumptions

- [TEST-01](known-issues.md): one browser timeout under a concurrent build. The cause is unconfirmed. Monitor CI.
- [TEST-03](known-issues.md): `contract` and `files` server tests can time out together (shared job queue).
- The reading place is the heading under 35% of the window, kept after 3 s of the student's own scrolling.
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

**3.2 One Continue at the top of Home** ([P3-03](audits/phase-3-daily-study-baseline.md#p3-03--home-buries-continue-under-four-other-sections-medium)).
*Where was I* is still about a screen down (1.0 desktop, 1.2 phone), the last screen in the Phase 3 goal. Home must
not gain sections. Then the "no text found" note on uploads and 3.5.

**Done when:** the 3.2 checks in the [roadmap](roadmap.md#next-up) pass, and the walkthrough's *come back later*
step needs no scrolling at either width.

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
