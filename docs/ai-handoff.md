# Development handoff

The current snapshot only. Replace it at the end of each session; move evidence from finished work
to the [verification log](verification-log.md). Check `git status -sb` and GitHub before trusting it.

## Snapshot

**Last updated:** 26 December 2026.
**Objective:** Phase 3, daily study. 3.3 (continue at the passage) is done locally; next is 3.4.

**Branch and PRs.** [#89](https://github.com/kSabchev/notecyclopedia/pull/89) (the plan and the 3.1 baseline) is
merged; `main` is at `b6a29cc`. Branch `feat/resume-at-passage` holds 3.3, uncommitted, with migration
`0041_reading_place`. Run `pnpm db:migrate` after pulling it.

**Checks:** see the [verification log](verification-log.md#continue-at-the-passage-33). New flaky pair in the server
tests: [TEST-03](known-issues.md).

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

**3.4 Keep the lecture's tools in reach** ([P3-02](audits/phase-3-daily-study-baseline.md#p3-02--the-lectures-tools-are-far-from-where-the-student-reads-high)).
The original, the calculator and *Practise* are 5–25 screens from the passage. Then 3.2, the "no text found" note
on uploads, and 3.5.

**Done when:** the 3.4 checks in the [roadmap](roadmap.md#next-up) pass, and the walkthrough shows *compare the
original* and *try a related problem* without scrolling away from the passage.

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
