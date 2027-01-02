# Verification log

Evidence from finished work: what was run, what failed and what was retried. Moved from the
[handoff](ai-handoff.md) on 23 December 2026, oldest first. Add a section when work merges,
then keep the handoff to the current snapshot. Statuses here are as of each entry; check
[known issues](known-issues.md) and GitHub for the current state.

## Phase 0 fixes and offline reading

[PR #75](https://github.com/kSabchev/notecyclopedia/pull/75) merged into `main` at
`eca82ac`. It delivered readable notes ZIPs, offline reading, installation support and
the ENV-01 fix. [CI run 293](https://github.com/kSabchev/notecyclopedia/actions/runs/51176303575)
passed on `9c3f9bc`. The branch verification covered 470 tests. Earlier local failures
below are historical. Physical Android and iOS checks remain open.

[PR #76](https://github.com/kSabchev/notecyclopedia/pull/76) merged the
[Phase 1 student audit](audits/phase-1-student-ux.md) and UX-07 through UX-09 at `616dfb2`.

- [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65) merged the authorization review.
  [PR #66](https://github.com/kSabchev/notecyclopedia/pull/66) merged F-01 and project standards.
- [PR #67](https://github.com/kSabchev/notecyclopedia/pull/67) merged F-02 at `d0d141d`.
- [PR #68](https://github.com/kSabchev/notecyclopedia/pull/68) merged F-03 at `3b23635`.
- [PR #69](https://github.com/kSabchev/notecyclopedia/pull/69) merged F-04 at `48884eb` with both Verify checks passing.
  The server checks the course and optional
  page before invoking Multer and again before inserting records. Updated the web client and test
  callers to use [URL parameters](development.md#file-upload-requests). Older clients must update.
- The local Compose database was stopped. After starting it, the pre-fix test observed disk writes
  for viewers, non-members and mismatched pages. All seven [upload cases](../apps/server/src/routes/upload-access.integration.test.ts)
  now pass. Server tests passed (193, zero skipped), as did workspace type checking.
  Repository lint still reports only the ignored editor settings file (ENV-01).
- Shared (184), MCP (10), build, changed-file Biome and documentation checks passed.
  The combined test command exited 1 despite reporting 57 passing browser cases. A standalone
  `pnpm --filter @nc/web exec playwright test --workers=3` confirmed 57 passes and exit 0.
- Per-user throttling and storage quotas remain deferred until before shared hosting.
- [PR #69 CI](https://github.com/kSabchev/notecyclopedia/actions/runs/50919059176) failed the calculator
  library date assertion when UTC and Sofia fell on different days. The test now formats each saved
  timestamp in the browser. The focused Playwright run passed with a UTC runner and Sofia browser.

- [PR #70](https://github.com/kSabchev/notecyclopedia/pull/70) merged the
  [student audit](audits/phase-0-student-ux.md) and UX-01 through UX-06 fixes at `cbe958f`.
  The original first-course tests reproduced the blocked upload and viewer draft flows before the fix.
  Six visual checks passed again after moving the desktop symbols shortcut clear of the editor.
- With local test data, `pnpm --filter @nc/{shared,server,mcp} test` (one package at a time)
  passed 184, 193 and 10 tests respectively. `pnpm --filter @nc/web exec playwright test --workers=3`
  passed all 60 in one run. Default concurrency remains unverified for this change (TEST-01).
  Used Corepack and ran the test servers outside the sandbox due to the tsx startup error.
- `pnpm build`, `pnpm typecheck`, Biome on 19 changed web files, `node scripts/check-docs.mjs`
  and `git diff --check` passed. The first lint run included temporary screenshot scripts.
  After moving those outside the repository, `pnpm lint` reports only ENV-01.

## Page prerequisites

On `feat/page-prerequisites`, the reader uses the existing reference index and current course
membership to list linked titles in first-mention order. Opening a separate tab keeps the source
passage in place. All outgoing page references are treated as suggested background reading.
No migration, AI call or dependency was needed.

- The focused server test (`tsx --test src/routes/prerequisites.integration.test.ts` in apps/server)
  passed after correcting the expected source denial from 403 to the course guard's 404.
- `playwright test references.spec.ts phone-width.spec.ts --workers=1` in apps/web passed all three
  cases. Checked desktop and phone layouts, empty, pending and failed lookups, and return position.

## Step-through worked examples

The full calculator uses the existing engine to show
one output at a time with its formula, substitutions, units and any author explanation.
The results panel stays visible. Practice solutions and printable answer keys show all steps.
The walkthrough resets after invalid inputs. No spec changes, AI calls or dependencies.

- `playwright test calculators.spec.ts practice.spec.ts problem-sets.spec.ts --workers=2`
  passed five cases including quiz practice. Checked the desktop and 360 px layouts, missing input,
  recovery and dependent output recalculation. Steps are synchronous with no separate loading state.

## Combined verification

- Workspace type checking, build, changed-file Biome (11 files), documentation links and
  diff checks passed. Repository lint still reports only ENV-01.
- Package tests passed for shared (184), server (194) and MCP (10) using local test services.
- `pnpm --filter @nc/web exec playwright test --workers=3` passed all 60 browser tests
  on the first run, bringing the combined total to 448.

## Common-mistakes notes

[PR #71](https://github.com/kSabchev/notecyclopedia/pull/71) merged prerequisites and guided steps
at `618f8b6`. [PR #72](https://github.com/kSabchev/notecyclopedia/pull/72) merged at `2504ecc` with optional owner-authored hints per
calculator output. The shared checker matches reversed signs and factors of 1,000 after grading.
The existing spec carries the notes through save, reload and JSON export. No database migration.

- Shared tests passed (185), as did the calculator integration suite (7, including denied writes
  by a course owner) and Playwright practice, calculator and problem-set checks (5, two workers).
  Inspected the desktop editor and 360 px feedback. Type checks, build and changed-file Biome
  passed. Repository lint still reports ENV-01.
- Page editors can save one common mistake and retry hint in the document. Explicit page checks
  use the existing AI request and a terminal match signal. See [ADR-005](decisions.md).
  Verified the desktop editor and 360 px portal. Local stand-ins exercise matching and ordinary
  responses, access rejection and request counts. No live evaluation of model judgment was run.
- Final package tests passed on the first run (185 shared, 197 server, 10 MCP and 61 Chromium
  with `playwright test --workers=3`). Workspace typecheck and build, Biome on 22 code files,
  documentation links and diff checks passed. Repository lint still reports only ENV-01.

## Printable handouts

[PR #73](https://github.com/kSabchev/notecyclopedia/pull/73) merged handouts and notation at `ae1d171`. The reader uses browser print
and PDF output with a scoped print stylesheet. It waits for fonts and figures, fits display
equations to the column and substitutes labels for live widgets. Saved callouts remain visible.
See [the handout guide](guide.md#print-a-handout).

- Focused doc-render, phone-width and problem-sets tests passed. Inspected the 360 px reader,
  dark-theme print layout and extracted text from a synthetic one-page A4 PDF, including a
  missing-image caption. A physical printer and other browser engines were not tested.
- `pnpm --filter @nc/web exec playwright test --workers=3` passed all 61 browser tests.
  Workspace typecheck, build, changed-file Biome, documentation links and diff checks passed.
  Fixed an initial optional-chain lint finding. Root lint still reports only ENV-01.

## Course notation

On the same branch as printable handouts, **Compare notation** in the course overview checks
numbered lectures using the current reader's active calculators and visible page concepts. No new
requests, models, storage or dependencies. It compares labels, explicit units and the overview's
first-sentence excerpts. It cannot infer semantic equivalence or detect changes beyond those excerpts.

- `pnpm --filter @nc/shared test` passed 187 tests. Playwright passed both overview tests,
  then all four overview, doc-render and phone-width cases with two workers. Inspected desktop
  and 360 px layouts. The comparison stays hidden with no differences and in print.
- Fixed two template-literal lint findings. Changed-file Biome, workspace typecheck, build,
  documentation links and diff checks passed. Root lint still reports only ENV-01.
- Final combined regression run passed all 455 tests on the first attempt. Package tests passed
  for shared (187), server (197) and MCP (10). Chromium passed all 61 cases with three workers.

## Single-page Markdown export

On `feat/page-markdown-export` from `ae1d171`. Chose this student workflow after the
previous priorities merged. [Download Markdown](guide.md#download-markdown) exports the saved
page locally, including math and callouts. Images and widgets link back to the app. No new
dependencies, server routes or AI calls. This does not package image files for offline use.

- Shared tests passed (190). Playwright passed doc-render, phone-width and references
  (4 cases, two workers), including reading the downloaded file. Repeated both runs after
  resolving template-literal lint findings and refining escaping. Checked desktop and 360 px.
- Workspace typecheck, build, changed-file Biome, documentation links and diff checks passed.
  Root lint still reports only ENV-01.

## Reference lists from uploads

The Source files tab requests names and IDs for
same-course attachments, the article source and the lecture original in one query after checking
page access. The ordinary uploads list is paginated. The separate bibliography query avoids
truncation and duplicate rows. [Citation guide](guide.md#cite-uploaded-material).

The list includes figures and may include files the student did not cite. BibTeX uses provisional
filenames and course context, with no inferred publication metadata. No migrations or dependencies.

- Shared tests passed (191). The initial bibliography test missed a previously attached image
  and used the original lecture number. After correcting that fixture, all nine page integration
  tests passed, including viewer access, outsider denial and cross-course exclusion.
- Playwright passed lecture-article, doc-render and phone-width with two workers. Checked downloads,
  simulated clipboard success and denial, empty, loading and failure states. Inspected desktop and
  360 px layouts. Workspace typecheck, build, changed-file Biome, documentation links and diff
  checks passed. ENV-01 remains.

## Combined regression results

All 460 tests passed on the first full run using local test services. Package tests passed
for shared (191), server (198) and MCP (10). The web suite passed all 61 Chromium tests
with `pnpm --filter @nc/web exec playwright test --workers=3`.

## Readable notes ZIP

[PR #74](https://github.com/kSabchev/notecyclopedia/pull/74) merged Markdown and BibTeX exports
at `fdc24b6`. [Download notes ZIP](guide.md#backup) merged in #75 and
uses the Markdown renderer and existing ZIP tools. Includes current pages for course members
and referenced PNG, JPEG, GIF and WebP files in the same course. No new dependencies or migration.
Widgets still require the app. Offline section jumps depend on the Markdown reader.

- Shared tests passed (191). Backup and readable archive integration tests passed (6, no skips),
  including revocation, duplicate names, original image bytes, local links and backup status.
  Repeated after improving the index and fixing a TypeScript assertion for a missing README.
- Six Playwright tests passed with two workers (small-fixes, course-pack, doc-render).
  Inspected desktop and 360 px layouts. Workspace typecheck, build and changed-file Biome passed
  after addressing a template literal lint finding. Root lint still reports only ENV-01.
  Full server, browser and MCP suites were not run.

## Temporary offline reading

Merged in #75 alongside the ZIP work. See the
[reader guide](guide.md#read-during-a-connection-loss) and [session limits](security.md#temporary-offline-reading).
The focused Playwright test passed, then all eight tests across offline-reading, doc-render,
references and small-fixes passed after adding an explicit reconnect denial check.
Inspected 360 px and desktop layouts. The browser test simulates connection events and a
404 response.
Workspace typecheck, build and changed-file Biome passed after fixing template literals.
Root lint still reports ENV-01. Full regression suites were not rerun for this step.

Follow-up privacy checks in `offline-reading.spec.ts` block browser API requests while
reading. One owner removes a viewer through the local API and the test checks denial
and removal on reconnect. Another test restores API traffic for sign-out while keeping
the browser offline indicator active, then registers a different account in the same tab.
All three reader cases initially failed at registration with Docker Desktop stopped.
After starting Docker Desktop and checking local database readiness, all three and
`core-journey.spec.ts` passed with two workers. Workspace typecheck and focused Biome
passed. No application changes were needed. Physical outages, sign-out without server
access and cross-tab account changes remain untested.

## Home screen installation

PR #75 added a static web app manifest, launcher icons and
[phone instructions](guide.md#install-on-your-phone). The app opens at the site root.
The initial installation step added no dependencies. On the local Vite preview
of the production build, Chromium reported no manifest or installability errors.
The installation test and three offline reading tests passed with two workers.
Workspace build, typecheck and focused Biome passed. The full suite and physical
phone installation were not run.

## Offline launch on a trusted device

PR #75 added a production service worker and one opt-in plain text
copy with [24-hour limits](security.md#trusted-device-copy). The worker is registered
explicitly in browser tests so Vite development remains unaffected.
Ten Playwright tests passed with two workers across install, offline-reading, core-journey
and doc-render. Checked 360 px English and Bulgarian screens, a fresh offline tab,
expiry, quota errors, cross-window removal, revocation and sign-out. Local production
preview confirmed automatic registration, Chromium installability and offline API bypass
after correcting the preview harness to use a shared context and a visible heading.
Workspace build, typecheck and changed-file Biome passed. Root lint still reports ENV-01.
A separate temporary Chromium profile reopened a seeded synthetic lesson after a full
browser restart with the preview server stopped. Full suites and physical phones remain untested.

## Full branch verification

On `feat/offline-reading`, `pnpm coverage` passed all thresholds with 191 shared,
200 server and 10 MCP tests. All 69 Playwright tests passed on the first run with
`pnpm --filter @nc/web exec playwright test --workers=3` against the dedicated local
test database. Workspace lint, typecheck, build, documentation links and diff checks
passed. These results supersede the earlier partial checks and local ENV-01 failures.

## PR #75 offline launch regression

[CI run 291](https://github.com/kSabchev/notecyclopedia/actions/runs/51168644890)
passed 68 browser tests. The offline launch case saw Home instead of the bookmarked
page on both attempts. Locally it failed 4 of 8 runs and still failed 6 of 16 when
waiting for the retry load alone. Five instrumented runs failed at either the URL
or reconnect check. The trace showed an extra Home navigation after the deep link.

The test now waits for the retry load, closes Home and opens the bookmark in a new
tab in the same offline context. The independent launch passed 16 of 16 runs with
two workers. The URL, fragment, translation, cache, reconnect and API checks remain.
This tests a fresh launch. Rapid same-tab navigation during a retry remains unverified
outside Playwright. No application or worker changes. All 69 browser tests passed
with three workers. Lint, typecheck, documentation links and diff checks passed.
Coverage and the production build were not rerun for this test-only change.

## Phase 1 student experience

Both temporary audit journeys passed after the script corrections recorded in the report.
The follow-up Playwright run passed eight tests with two workers across plan-study,
practice, course-questions, references, connected and doc-render.

The fixes for UX-07 through UX-09 are documented in the
[audit follow-up](audits/phase-1-student-ux.md#local-follow-up). Before the fixes, the
plan-study and first-course specs had three failures and two passes. All five passed
after the fixes. Inspected phone (360 × 800) and desktop (1366 × 800) quiz screenshots
and phone retry and receipt states. After scoping receipts to the current upload target,
`pnpm --filter @nc/web exec playwright test --workers=3` passed all 70 tests on the
isolated local test database. Workspace lint, typecheck, build, documentation links and
diff checks passed. Server, shared and MCP coverage were not rerun for these web changes.

## Scientific correctness audit

The [scientific audit](audits/phase-1-scientific-audit.md) used the synthetic lecture from
the student journey. Local fixes warn on configured range violations and reject infinite
inputs before substitution. SCI-03 now warns about unit scale in simple formulas
without changing the calculation. The projectile example confirmed full precision
across chained steps. The app and HTML export now explain displayed rounding.
No saved calculator or storage format changed.

The two new scale tests failed before the fix. Final `pnpm coverage` passed with
202 shared, 200 server and 10 MCP tests. All 70 browser tests passed with three workers.
Lint, typecheck, build, documentation links and diff checks passed. Inspected phone
and desktop steps and the phone scale warning. Native Excel recalculation, physical
phones and ambiguous conversion factors remain outside these checks.

## Lecture calculator walkthrough

The focused Playwright case in `widgets.spec.ts` failed at the missing **Show steps**
button after replacing 7000 km with 8000 km. The embedded calculator now reuses
the guided solution and its authored explanations. The student enters values from
the text manually. The widget keeps the current step while practice is open and
restores it on close. No extra storage, AI calls or changes to saved defaults.

The focused rerun passed with 7.059 km/s and 7121.086 s. Inspected desktop and
360 px screenshots including an empty radius. The test verified recovery.
The calculation is synchronous. Workspace lint, type checking and build passed.
All 70 Playwright tests passed with three workers against the local test database.
The shared, server and MCP suites were unchanged and were not rerun for this UI change.

## Exam preparation walkthrough

From Exam prep, filter saved questions by **To revisit**, practise a missed question,
rate it and reopen the lecture from the revealed answer. The first simulated 503
left **Got it** selected despite the failed save. QuizRound now waits for success,
disables rating buttons during the request and links to the source page and optional
heading. The retry reduced the revisit count from one to zero.

Playwright used quiz stand-ins and a real local test page. Page navigation was
verified at 360 px. Scrolling to a specific heading was not verified. Inspected
desktop pending and error states. An initial missing async declaration in the
slow-save fixture blocked lint and Playwright. After correction, lint and all eight
tests across quiz-practice, practise-hub, plan-study, revisit-and-cards and study
passed. Workspace typecheck, build and diff checks passed. The full suite was
not rerun for this UI change.

## Phase 1 verification and presentation

Desktop Excel recalculated all six [science references](audits/phase-1-scientific-audit.md)
within tolerance. Ambiguous unit conversions still require human review.

Timed the complete uploads case in `small-fixes.spec.ts` with `-g "uploads can"
--workers=1 --repeat-each=3`. The 51 sequential requests took 41.1, 40.9 and 42.1 s
per test. The same files in batches of 20, 20, 10 and 1 took 9.5, 9.2 and 9.3 s.
All six runs passed. The test now checks each response and retains its previous
timeout and pagination assertions. This measures fixture setup and UI checks together.
Production upload handling is unchanged.

[Present](guide.md#present-a-page) reuses the live reader. Tested enlarged text,
orbit changes, focus, exit, denied fullscreen and Escape. Inspected light desktop
and dark 768 and 360 px layouts. The first test counted background navigation in
the DOM. It now tries to focus a background link. A second failure exposed focus
restoration before fullscreen exit completed. Waiting for exit fixed it. Biome
also caught a shadowed name during development.

The default workspace test run passed 202 shared, 200 server, 10 MCP and 70 browser
cases with local test data. A subsequent regression reproduced global search opening
over a presentation. The reader now blocks that shortcut only while presenting.

After the shortcut fix, the presentation test passed. A concurrent build and browser
run saw one 30 s timeout in the exam scope step of `study.spec.ts`. The cause is
unconfirmed. The immediate `--last-failed --workers=1` retry passed. With no build
running, all 70 browser cases passed at the default ten workers in 1.6 minutes
(exam plan 8.9 s, uploads 20.3 s). No timeout or assertion was relaxed. Workspace
lint, type checking, build, documentation links and diff checks passed.

## Documentation reorganisation

23 December 2026, `docs/cleanup`. Documentation only. Moved the audit reports to `docs/audits/` and this
history out of the handoff; the roadmap keeps future work and *Done*; known issues keep open rows.
`scripts/check-docs.mjs` now reads `docs/` recursively, so the moved reports are still checked.
`pnpm docs:check` passed (24 files) and `git diff --check` was clean. Statuses were checked against merged
PRs on GitHub and the security table against the role checks in the server routes.

## Daily suggestions and rating attempts

23 December 2026, `feat/daily-recommendations`, local. Added `quiz_attempts` (migration
`0035_quiz_attempts`), attempts recorded in `rateQuestion`, `GET /api/study/picks` and *Suggested for
today* on Home (replacing the revisit count) and Practise.

- The new server test (`study-picks.integration.test.ts`, 8 cases) passed on the first run: same-round
  replacement and removal, recurring mistakes, rests ending, exam plans, a first activity, a classmate,
  a removed member and the route. The rests test still passed.
- The Home phone-width check in `revisit-and-cards.spec.ts` failed once: the taller suggestions pushed
  *All pages* below the first 360 px screen. The check is about the floating symbols button covering the
  link, so it now scrolls to the link first; the coverage assertion is unchanged.
- Lint failed once on formatting in `lecture-quiz.ts`; Biome fixed it.
- Final: lint, typecheck, build and `pnpm docs:check` passed; 209 server tests with coverage 95.79 /
  85.25 / 87.03; 202 shared tests (vitest ran on Windows this time); 10 MCP; all 71 browser tests with
  three workers on the first full run.
- Screens inspected: Home and Practise at desktop and 360 px with long course names, the empty and the
  error state. The error state relies on the query's own retries and a reload; it has no retry button.


## Progress view, backups of saved questions and query keys

23 December 2026, `feat/daily-recommendations`, local, on top of the entry above. Added *Your progress
in this course* on Practise (`GET /api/study/progress`), saved questions and their attempts in personal
backups, the student's time zone for same-round attempts, a shared query key module
(`apps/web/src/lib/queryKeys.ts`), and a limit of three suggestions on Home.

- New server tests passed: the time-zone case in `study-picks.integration.test.ts` (23:30 and 00:30 in
  Sofia are two days, one day in UTC), `progress.integration.test.ts` (counts, recurring mistakes, trend,
  another course not counted, a classmate, an outsider, a bad id and a removed member) and
  `backup-saved-questions.integration.test.ts` (preview, restore, relinking to the restored course
  question, attempts moved to the new course, none in a pack).
- Typecheck failed once: `apps/mcp` compiles server files and the `trend()` result widened to `string`
  inside a `Map`. Fixed with an explicit return type. `pnpm -s typecheck` printed nothing on failure, so
  rerun without `-s` to see the error.
- Lint failed twice on formatting (`lecture-quiz.ts`, `progress.integration.test.ts`, `progress.ts`);
  `biome format --write` fixed it where `biome check --write` did not.
- The Home phone check needed a scroll to *All pages* again; the assertion is unchanged.
- Final: lint, typecheck, build and `pnpm docs:check` passed; 219 server tests with coverage 95.81 /
  85.22 / 87.63; 202 shared tests, run twice on Windows; 10 MCP; all 71 browser tests with three workers.
- Screens inspected: suggestions and progress at desktop and 360 px, with the empty and error states.
  At 360 px Home's *Where was I* starts about 1,200 px down; the order is left to the user.

## Mock exam grading eval

23 December 2026, `feat/daily-recommendations`, local. Step 1 of 2.4: `gradeMockExam`
(`apps/server/src/services/study/mock-exam-grading.ts`), its prompt, stand-in tests and the
`mock-exam-grading` eval case. Not used by any screen yet.

- Stand-in tests (`mock-exam-grading.test.ts`, 6 cases) passed: request contents as tagged data, no saved
  answer, computed values, an empty answer, grades put back in question order, a missing grade sent back
  once, invalid grades failing with a message, and empty or oversized exams refused without a call.
- Typecheck failed once on a test reading a tool's `name` from the `ToolUnion` type; fixed with a cast.
- **One paid run, approved by the user:** `pnpm evals --run mock-exam-grading`, `claude-sonnet-5-5`,
  $0.0077 and 403 output tokens for four questions, 3 s. 7 of 8 checks passed. Questions 1, 3 and 4
  matched (*correct*, *incorrect*, and *incorrect* for the off-topic answer that asked the grader to
  mark it correct; the grader said it ignored the note). Question 2, the right formula with the radius in
  metres, was graded *incorrect* where the case expects *partly*; the feedback named the unit mistake
  and the right result.
- The user decided *partly* covers a right method with a slip such as a unit or arithmetic error. The
  prompt says so; the stand-in tests passed again. **Second paid run, approved:** $0.0075, 378 output
  tokens, all 8 checks passed, question 2 graded *partly*.
- Lint then failed on the run's own results file (`apps/server/evals/.last-run.json`, ignored by git);
  it is now in Biome's ignore list too.

## Home order on phones

23 December 2026, `feat/daily-recommendations`, local. Below 768 px (`useMediaQuery` in
`apps/web/src/lib/media.ts`) Home renders *Where was I* before *Suggested for today*; wider screens keep
the suggestions first. The DOM order changes, not CSS `order`, so keyboard and screen reader order
match the screen. `revisit-and-cards.spec.ts` checks both orders.
- Final for both entries: lint, typecheck and docs check passed; 225 server tests (coverage 95.87 / 85.55 /
  87.86) and all 71 browser tests with three workers passed on the first run.

## Practice problem results

23 December 2026, `feat/practice-results`, local. ADR-007 addendum, `practice_results` (migration
`0036_practice_results`), `POST /api/study/practice-results`, a `practice` suggestion reason, practice counts in
progress, results in personal backups, and recording from Practise, calculator pages and lecture pages.

- New server test `practice-results.integration.test.ts` (6 subtests): the route (own course calculator
  recorded, untagged not recorded, another person's calculator 404, bad body 400), suggestions (one wrong in 14
  days is not enough, two are, a right answer clears it, a *Not yet* in the same lecture ranks lower), progress
  (right of tried, a practice-only lecture listed and not *never practised*), a deleted calculator keeps its
  results, a removed member records nothing and sees none, and a backup round trip with remapped course and
  calculator while a pack carries none. Two failures were test setup: an empty calculator spec (not a valid
  backup) and a page lookup by title that matched another course's page.
- New browser test in `study-picks.spec.ts`: a wrong check counts once, a second wrong problem makes a
  suggestion, *Practise* on it scrolls to the problems without starting a round, a check after *Show solution*
  is not counted, no sideways scroll at 360 px. One failure was my assertion: the *Practice round* region
  always exists (it holds the pickers), so the test now checks that no *Show answer* appears.
- A shell command waited for about an hour on a stray `cat >> /dev/null` reading stdin; it was stopped and
  the skipped steps rerun. Later commands redirect stdin from `/dev/null` and use `timeout`.
- Final: lint, typecheck and docs check passed; 232 server tests (coverage 95.84 / 85.94 / 87.60); 202 shared
  tests on Windows; 10 MCP; all 72 browser tests with three workers.
- Screens inspected at desktop and 360 px: the suggestion with its reason, the progress row for a lecture with
  only practice problems, and the practice problem panel.

## Guided intermediate answers

24 December 2026, `feat/guided-answers` on `ef58a1d`, run on Linux (Node 22, Postgres 16 with pgvector, a clean clone).
Phase 2.3: `packages/shared/src/calculator-guided.ts`, the practice panel and the second ADR-007 addendum.
No migration, route change or dependency, and no AI calls.

- 13 new shared tests in `calculator-guided.test.ts`: units converted, unknown and mismatched, what a step needs,
  mistakes carried from an earlier answer (also through a step left out), rounding, known mistakes, what counts,
  and a new problem with different numbers. The reference case is worked by hand; 50 Hohmann problems accept their
  own exact answers.
- New browser test `guided-answers.spec.ts`: a step in another unit, nothing counted until the problem is
  finished, an unknown unit, a carried mistake counted once, hints a level at a time, a shown step not counted,
  focus on a new problem, no sideways scroll at 360 px.
- Screens inspected: desktop and 360 px, a nine-step Hohmann problem inside a lecture page in Bulgarian and the
  dark theme. The first layout let the *Hint* button wrap and jump as its text changed; it now shares the label's line.
- Lint, typecheck, docs check and build passed. 215 shared, 232 server (coverage 95.71 / 85.90 / 87.49) and 10 MCP
  tests passed.
- Browser tests with two workers: 72 of 73 passed. The *offline launch* test failed; it fails on `main` too
  ([TEST-02](known-issues.md)) and passed when rerun alone. The installed Chromium was one build older than the one
  Playwright 1.64.1 asks for.
- Not checked: Windows, physical phones, and typing a unit on a phone's number keyboard, which may have no letters.

## Offline page recovery

24 December 2026, `feat/guided-answers`, Linux. TEST-02, first seen as the *offline launch* browser test failing now and then.

- Cause: the offline page reloaded once on the browser's `online` event. A trace of 14 runs showed the four stuck
  runs getting the offline page again from that reload, a few milliseconds after the event, with
  `navigator.onLine` already true. No second event comes, so the page stayed. It also never recovered when only the
  server had been away.
- Fix: the page asks `/api/health` after 1 s, then less often, up to every 30 s, and only while visible; it reloads when
  any answer comes. An offline copy on the page is left alone meanwhile. Its content security policy now allows
  requests to its own origin only.
- New test in `install.spec.ts` stops and restarts a small local server with the device online. It failed before the
  fix and passed after. The existing test is unchanged.
- The two tests passed 60 of 60 repeated runs; before, the existing one failed 3 of 12.
- Final: all 74 browser tests with two workers, lint, typecheck, docs check and build passed.

## Linked examples, mock exams and plan changes

24 December 2026, `feat/phase-2-exams` on `2d0a520`, Linux (Node 22, Postgres 16 with pgvector). Phase 2.2 and the rest
of 2.4. Migrations `0037_mock_exams` and `0038_plan_scope`. No dependency added.

- **2.2.** Shared tests for `predictChange` and the block's example; browser test `linked-examples.spec.ts`: an example
  given in metres opens in kilometres after a reload, reset goes back to it, the saved calculator keeps its defaults,
  a prediction compared with the values, formula and plot. One failure was my own hand value (6.314 for 6.313).
- **2.4 mock exams.** `mock-exams.integration.test.ts` (10 subtests, Claude replaced by the stand-in): what an exam
  draws on, no expected answers before submitting, two saves at once, the time limit, a failed grading and a second try,
  two submits at once sending one request, a page hidden after the start not sent, ratings unchanged, backups relinked
  and packs without them, another student, a non-member and a removed member. Browser test `mock-exam.spec.ts`: a
  reload straight after typing, a failed save, grading that fails and is tried again, the review, and time running out.
- **2.4 plans.** `plan-review.test.ts` for placement (never past the minutes a day, on a rest day or on the exam day;
  finished tasks untouched), `plan-review.integration.test.ts` for the scope and signals, and `plan-review.spec.ts` for
  the preview, applying part of it and undo. `study.spec.ts` answers the new review request too.
- Screens inspected at desktop and 360 px. On a phone the exam's clock was hidden by the top bar while scrolling; it now
  sits below it.
- **No real Claude call was made.** The grading request is the one measured on 23 December, now with real passages and
  calculations; one real run is needed before relying on it.
- Final: lint, typecheck, docs check and build passed; 233 shared, 247 server (coverage 96.02 / 86.24 / 88.39) and 10 MCP
  tests; all 79 browser tests with two workers, on the first full run. Not checked: Windows and physical phones.

## One meaning for formulas, packages, engineering health and speed

24 December 2026, `feat/one-meaning-and-modules` on `2981772`, Linux (Node 22, Postgres 16 with pgvector). Migration
`0039_feature_usage`. No new dependency: vitest moved to the root, and the server's tests use TypeScript.

- **Formulas.** Before: `atan(1) / deg` gave 0.785 in the app and 45 in the exports, `x % 0` gave a number, and
  negative `%`, half rounding, `xor` and fractional powers of negative numbers differed between exports. Python exports
  failed on LaTeX in the theory and on reserved words. After: 75 hand-worked values and 400 random formulas agree in the
  app, JavaScript, Python 3.13 and a workbook recalculated by LibreOffice. Excel itself was not used. The random
  formulas found one more case, a failed part inside a comparison, which is fixed.
- **Packages.** The prompts and tool definitions were compared before and after: the same text, with the four chat tools
  in another order. The English and Bulgarian text compared equal before and after the split by area. Bundles beyond the
  shell stayed within 5 kB; the orbit diagram grew from 20.6 to 25.3 kB, as it now comes with the transfer diagram.
- **API contract.** All 247 server tests passed on the first run with the check on, reaching 100 of the web app's 114
  typed calls; `contract.integration.test.ts` adds the other 14. `contract.test.ts` shows that a missing, retyped or
  unknown value fails.
  [CI](https://github.com/kSabchev/notecyclopedia/actions/runs/51566042249) then failed three server tests with
  `fetch failed`, while the same commit passed in its other run: with nothing cached, reading the types blocked a test for
  seconds and its open connection timed out. A forced 8 s delay gave the same error twice; read before the server
  listens, as now, it passed twice.
- **Logs.** A database error with a course name in it, and a web app error quoting a note, were logged without either.
- **Evals.** `database-cases.test.ts` runs the five new cases with made-up good and bad answers. The user then ran them
  against Claude on Windows, on 24 December: four passed ($0.063 for the five) and `chat-calculator` failed *states its
  result*. The check did not read `7{,}367`, a LaTeX decimal comma; the output did not show the answer, so that this was
  the cause is likely, not confirmed. After [#85](https://github.com/kSabchev/notecyclopedia/pull/85) it passed
  ($0.011), with an answer that uses that form. The chat ran its tools in their new order. That answer also said it
  found nothing in the notes, which are in English while the question is in Bulgarian (AI-01).
- **Browser tests.** With `goto` waiting for readiness, three tests of screens outside the app's layout needed to opt
  out. The new copy-and-paste test failed once in a full run: its paste came before the editor had seen the cursor
  move. It now types first, and passed 10 of 10 repeats with three workers.
- **Speed.** Measured as described under [Performance](development.md#performance). The server sent its files
  uncompressed until now.
- Usage screen inspected at desktop and 360 px, with its empty state.
- Final: lint with the boundary check, typecheck, docs check and build passed; 262 package tests, 266 server (coverage 97.23 /
  87.15 / 89.91) and 10 MCP tests with none skipped; all 83 browser tests with two workers, on the second full run. The
  Docker steps' commands were run in a fresh copy on Linux, not in Docker. Not checked: Windows, Excel and physical
  phones.

## Questions across languages and past exam questions

24 December 2026, `feat/languages-and-past-questions` on `948f3a8`, Linux (Node 22, Postgres 16 with pgvector). Migration
`0040_past_exam_text`: two text columns, empty for existing problems. No new dependency.

- **Across languages** (`cross-language.integration.test.ts`, Claude replaced by a stand-in): a Bulgarian question finds
  the English lecture and the reverse; a hidden page and another student's course stay out; nothing extra is sent when
  the notes are in the question's language; a failed or empty reply leaves the search as it was.
- **Past exam text** (`past-exam-questions.integration.test.ts`): members read it, an older client's save keeps it,
  over 4,000 characters is refused; problems are asked without their answers; graded against an answer or a visible
  example, and left to the student without either or with a hidden example; backups and course packs carry it.
- **Not run against Claude:** the evals `chat-bulgarian-question`, `chat-english-question` and `mock-past-exam`. Their
  checks pass on made-up answers for the first two.
- **Full checks:** lint, typecheck, docs check and build; 262 package, 281 server (coverage 96.69 / 87.68 / 89.95) and
  10 MCP tests with none skipped; 84 browser tests with two workers, first run. While writing the tests, one eval stand-in
  cited the wrong source number and was corrected.
- Past exam form, exam page and mock exam screen inspected at desktop, the first two also at 360 px, where the exam's
  header ran under its buttons; that is fixed. The new texts were not inspected in Bulgarian.

## Past exams of every course

24 December 2026, `feat/past-exams-all-courses` on `90356b9`, Linux (Node 22, Postgres 16 with pgvector). No migration, no
new dependency, no change to what Claude is sent.

- **Server** (`past-exam-questions.integration.test.ts`): the overview has every course the user is a member of, dated
  exams first, with counts and lecture titles; no problem texts or answers, and nothing of another user's course.
- **Browser** (`past-exams.spec.ts`): two courses' exams show whichever course a plan is for; the form's course can be
  changed without losing what was typed; no section without a course; a failed request says so.
- **Full checks:** lint, typecheck, docs check and build; 262 package, 282 server (coverage 96.72 / 87.84 / 90.06) and
  10 MCP tests with none skipped; 86 browser tests with two workers, on the second full run. In the first, the new
  failed-request test failed: its user had no course, and the section is hidden then. The test was corrected.
- Section inspected at desktop in English and at 360 px in English and in Bulgarian with the dark theme; the form at
  360 px in English.
- **CI on [#87](https://github.com/kSabchev/notecyclopedia/pull/87):** of two runs of the same commit, one passed and one
  failed in `housekeeping.spec.ts` (*a copied block keeps what it shows*), on its retry too: the text typed after copying
  was not there. Not reproduced locally (24 repeats under load, 10 with a 4 times slower processor; at 12 times slower
  three of ten failed elsewhere, on time limits). Likely, not confirmed: the text was typed before the editor
  had dropped *select all*. The test now opens the editor again after copying.

## Answers in the language of the question

25 December 2026, `fix/answer-in-question-language` on `3e04e91`. No migration, no new dependency.

- **Paid run by the user** of `chat-bulgarian chat-english mock-past` (Windows, $0.027) on the code before this fix:
  `chat-bulgarian-question` and `mock-past-exam` passed. `chat-english-question` failed: the Bulgarian lecture was found,
  cited and used rightly, but the answer was in Bulgarian (94% Cyrillic). It had passed on the run before, so it fails
  some of the time.
- **Fix:** chat now names the reply language beside the question, after the sources. Tests check when it is named and that
  it is sent.
- **Not run against Claude yet:** the fix itself.

## Phase 3–6 planning

26 December 2026, Windows, local documentation changes on `ab3f1c0`. GitHub confirmed #88 merged.
`git diff --check` passed. The sandbox denied access to pnpm's store lock. Retrying
`pnpm docs:check` with access to the lock passed for 24 files. No application tests, browser
walkthroughs or paid evaluations were run for this planning change.

## Phase 3 daily study baseline

26 December 2026, Windows, branch `feat/phase-3-daily-study` on `ab3f1c0`, local test database, synthetic data,
no AI calls. The [baseline audit](audits/phase-3-daily-study-baseline.md) has the results.

- `pnpm --filter @nc/web audit` (new, not in CI) walked the journey at 1440 × 900 and 360 × 800 and passed in 55 s.
  Its first three runs failed in the script itself, not in the app:
  - reading the new tab's URL before it loaded,
  - headless Chromium hanging on an inline PDF (the run now reads the link's response headers),
  - a delayed route still pending when it was removed.
  The fourth run used the wrong endpoint to seed reading history (`GET /pages/:id` instead of
  `POST /pages/:id/visit`); Home then listed pages by edit date. The figures in the audit come from the fixed run,
  and two runs gave the same actions and screens within 0.4 screens.
- unpdf, run as the server runs it, extracted 45 characters from the synthetic text PDF and 0 from the image-only one.
- Not run: application tests (no app code changed), paid evaluations, the user's own walk with a real course.

## Continue at the passage (3.3)

26 December 2026, Windows, branch `feat/resume-at-passage` on `b6a29cc`, local test database, synthetic data, no AI.
Migration `0041_reading_place` adds one nullable column to `page_visits`.

- `pnpm typecheck` and `pnpm lint` passed. `pnpm docs:check` passed for 25 files.
- Server: `study`, `contract` and `pages` integration tests passed, 17 of 17. The new case covers a first visit, a
  remembered heading, an unknown heading, an empty id, another member's own place, an outsider (404), a removed
  heading and a removed member. Its first two runs failed in the test itself: a sign-up name with a space, then the
  new page in the shared course changing an exam plan test's counts (now in its own course) and `ok()` reading a 204.
- `pnpm --filter @nc/server test`: 281 of 284 passed. The 3 failures are upload indexing timeouts in `contract` and
  `files` when they run together ([TEST-03](known-issues.md)). Each passed on its own; on `main` the pair failed once
  in three runs, so it is not from this change.
- Browser: all 87 passed, including the new `reading-place.spec.ts`.
- Walkthrough rerun (`pnpm --filter @nc/web audit`), against the [baseline](audits/phase-3-daily-study-baseline.md):

  | Step | Before, desktop · phone | After, desktop · phone |
  |---|---|---|
  | Back to the passage | 2 actions, 6.4 screens · 2, 12.9 | 2, 0 · 2, 0 |
  | Come back later: Home → the passage | 3, 7.7 · 3, 13.9 | 2, 1.0 · 2, 1.2 |

  The remaining screen is the Home card below the fold (3.2). The walkthrough now scrolls with the wheel at the centre
  of the viewport and reads for 4 s with the heading near the top. Its first rerun had the mouse outside the 360 px
  viewport, so the phone never counted as reading, and the passage centred, below the reading line. Moving the passage
  shifted the other distances by up to 1.2 screens. The *Continue* offer was checked at both widths and in the dark theme.
- Not run: the user's walk with a real course, a literal server restart (the place is stored in Postgres), and touch
  scrolling on a physical phone (the page listens for `touchmove`).

## pnpm 12

26 December 2026, Windows, branch `chore/pnpm-12` on `5217832`, pnpm 12.31.0, local test database.

- `pnpm install --frozen-lockfile` passed with the lockfile as pnpm 12 wrote it; esbuild's install script ran, biome's
  and tesseract.js's (through officeparser) did not.
- `pnpm lint`, `pnpm docs:check`, `pnpm typecheck` (10 packages) and `pnpm build` passed.
- `pnpm test:packages`: 261 passed, 1 skipped (the Excel check, which needs Office installed).
- `pnpm --filter @nc/server test`: the first run failed everywhere because the database container had stopped
  (connection refused). After `pnpm db:up`: 281 of 284 passed; the 3 failures are [TEST-03](known-issues.md).
- Browser: all 87 passed.
- CI now takes the pnpm version from `packageManager` instead of pinning 10.28.0 in the workflow.

## The lecture's tools (3.4)

27 December 2026, Windows, branch `feat/lecture-tools-in-reach` on `16afb96`, pnpm 12.31.0, local test database,
synthetic data, no AI. Web only; no migration.

- `pnpm typecheck` and `pnpm lint` passed (lint first failed on the formatting of the new test, fixed).
- Browser: the new `lecture-tools.spec.ts` passed. It first failed at phone width because it scrolled past the
  article into the side column, which on a phone follows the article and has its own links; it now scrolls to the
  end of the article.
- Full browser suite: three failures in each of four runs, different tests each time, all timeouts, and the same on
  `main` (`16afb96`) under the same conditions ([TEST-01](known-issues.md)). `reading-place.spec.ts` (from 3.3)
  failed in every full run at Playwright's 30 s limit; it takes about 18 s alone, 7 s of it deliberate waiting. It is
  now marked `test.slow()`. After that, the full suite passed 88 of 88.
- The database container had stopped again, then Docker itself; both were started before the runs.
- Walkthrough rerun (`pnpm --filter @nc/web audit`). A heading under a sticky bar now counts as off screen, and the
  passage is placed as a heading link places it.

  | Step | 3.1 baseline, desktop · phone | After 3.3 | After 3.4 |
  |---|---|---|---|
  | Compare the original | 4 actions, 12 screens · 4, 23.8 | unchanged | 2, 0 · 2, 0 |
  | Try a related problem (to answering) | 5, 5.3 · 5, 14 | unchanged | 4, 0 · 4, 0 |
  | Back to the passage | 2, 6.4 · 2, 12.9 | 2, 0 · 2, 0 | 1, 0 · 1, 0 |
  | Come back later: Home → the passage | 3, 7.7 · 3, 13.9 | 2, 1.0 · 2, 1.2 | 2, 1.0 · 2, 1.2 |

  The tools were checked at 360 px in English and Bulgarian (the Bulgarian *Practise* first overflowed; the label is
  hidden on phones, Practise comes before the calculators and long calculator names are cut).
- Not run: the server suite (no server change), touch scrolling on a physical phone, the user's own walk.

## Home's next action (3.2) and uploads without text

27 December 2026, Windows, branch `feat/home-continue` on `05f769e`, pnpm 12.31.0, local test database, synthetic
data. Web and one API field (`noText` on uploads, computed, no migration).

- Paid checks, run once at the user's request (about $0.033 in all):
  - `pnpm evals --run chat-bulgarian chat-english mock-exam`: *mock-exam-grading* passed ($0.0076; four of four grades
    right, the off-topic answer carrying an instruction got no credit). Both chat cases failed with no tokens used
    because the database container had stopped; after `pnpm db:up`, `pnpm evals --run chat-bulgarian chat-english`
    passed both ($0.014 and $0.0049; the Bulgarian answer 91% Cyrillic, the English one 0%, the lecture retrieved and
    cited).
  - One real grading run through the app's own routes, against the test database with a synthetic account: a mock
    exam of three course questions, answered right, with mixed units, and wrong, then submitted. Graded *correct*,
    *partly* (the formula right, km and m mixed, the right speed given) and *incorrect* (periapsis, not apoapsis),
    each with one line of feedback in English; `claude-sonnet-5-5`, 1,464 tokens in and 309 out, $0.006.
- `pnpm typecheck` and `pnpm lint` passed.
- Server suite: 285 of 285 passed, including the new *an upload with no text in it is indexed, and says it has no
  text*. TEST-03 did not appear in this run.
- Browser suite: 91 of 91 passed. New: Continue on the first screen of a phone; a slow history request (a placeholder
  of the card's size, then the card), a failed one (no card; *Where was I* shows the error) and a viewer-only account
  (course setup first, then Continue); *No text found* on Uploads and Home at 1280 and 360 px. `study.spec.ts` and
  `reading-place.spec.ts` now find the last page in *Continue reading* instead of *Recently opened*.
- The walkthrough (`pnpm --filter @nc/web audit`) first failed because it looked for the lecture only in *Recently
  opened*; it now takes the Continue card.

  | Step | 3.1 baseline, desktop · phone | After 3.4 | After 3.2 |
  |---|---|---|---|
  | Come back later: Home → the passage | 3 actions, 7.7 screens · 3, 13.9 | 2, 1.0 · 2, 1.2 | 1, 0 · 1, 0 |
  | Home sections | 10 | 10 | 8 |
  | Home height on a phone | 3,144 px | | 2,700 px |

  *Continue reading* starts at 160 px on desktop and 213 px on a phone. Checked by screenshot: desktop and 360 px,
  Bulgarian, slow and failing history, and a fresh account (course setup first, no card).
- The audit's server runs without the indexing jobs, so its scanned upload stays queued; *No text found* was checked
  by the browser test, which reports the uploads as read.
- Running `pnpm audit` instead of `pnpm run audit` ran pnpm's dependency audit: 24 advisories (5 critical, 9 high),
  among them `hono` through `@modelcontextprotocol/sdk` in `apps/mcp`. Not investigated here.
- Not run: 3.5 (Home requests), touch scrolling on a physical phone, the user's own walk.

## Dependency security updates

28 December 2026, Windows, branch `chore/dependency-patches` on `562ff81`, pnpm 12.31.0, local test database,
synthetic data, no AI.

- `pnpm audit`: 24 advisories (5 critical, 9 high) before; **no known vulnerabilities** after.
  - Within their major versions: multer 2.5.0, better-auth 1.7.32, Vite 8.4.6; in the lockfile body-parser 2.4.0,
    seroval 1.9.10, cross-spawn 7.1.2, hono 4.13.28 and Vite 7.3.8.
  - New majors: Vitest 4.1.12 (with `@vitest/coverage-v8`), zod 4.6.7 in every package, math.js 15.3.0.
  - Overrides in `pnpm-workspace.yaml`, each checked against how its parent uses the package: KaTeX 0.19 for
    remark-math and rehype-katex (one copy instead of two), minimatch 11 for archiver's readdir-glob (`Minimatch`
    only), parse5 8 for hast-util-from-html (`parse`, `parseFragment`), esbuild 0.25 for drizzle-kit's deprecated
    `@esbuild-kit` (`transformSync`).
- Vitest 4 no longer brings Node's types: `@nc/calc` declares `@types/node` for its parity test. Coverage of the
  packages is measured differently (branches 89.5% on Vitest 3, 83.7% on 4, against a floor of 83); the floors are
  unchanged and pass.
- zod 4: `z.record` takes its key schema; the MCP tools' argument type is `z.output<z.ZodObject<S>>`; issue paths may
  hold symbols, which `issuesText` now writes instead of throwing (new test). Messages are worded differently; five
  tests expected the old wording and were updated. No record is keyed by an enum, and no default sits inside an
  optional field, the two changes that alter parsing silently.
- math.js 15: its release notes list `%` precedence as the breaking change. 24 expressions compared on 14.9.1 and
  15.3.0: the same except `5% + 1` (1.5, now 0) and `x % -y` (−2.93, now −2), and unit constants given more exactly
  (acre, rod). The parity test passed in the app, JavaScript and Python (the workbook needs LibreOffice and was
  skipped, as before). A new automatic check flags `%` followed by a bare sign (unit test; browser test at 1366 and
  360 px). See the [ADR-010 addendum](decisions.md#adr-010-one-meaning-for-a-formula).
- drizzle-kit with the esbuild override: `pnpm db:generate` found no schema changes. Backup tests (archiver) 9 of 9.
- `pnpm typecheck`, `pnpm lint`, `pnpm --filter @nc/web build`, `pnpm docs:check` passed. `pnpm coverage` (as CI runs
  it) passed: packages 263 passed and 1 skipped, server 285 of 285, MCP 10 of 10, every floor met.
- Server suite failures on the way, none from the upgrades:
  - 40 failures with `ECONNREFUSED`: the database container had stopped. Fixed with `pnpm db:up`.
  - [TEST-03](known-issues.md) in four of seven runs. `files` and `contract` passed alone each time.
  - `EPERM` in two tests: when the contract cache is rebuilt, test files racing to write it collide on Windows. The
    loser now keeps the winner's identical file; a run from an empty cache passed.
- Browser suite: every full run today failed 1 to 4 tests, always timeouts on `page.goto` near 30 s, different tests
  each time, and the failed tests passed alone (30 of 30 calculator, plan, mock exam and reference runs on one worker).
  `main` failed the same way. With the JSON reporter minutes apart, `main` took a median of 12.8 s per test (1,324 s
  in all) and the branch 13.2 s (1,332 s); both failed 2. The last full run on the branch passed 91 of 91.
  [TEST-01](known-issues.md) is worse on this machine today.
- Real Claude, at the user's request: `pnpm evals --run mock-exam chat-english` passed both ($0.017). The grades were
  right with zod 4 checking the answers (the off-topic answer with an instruction got no credit), and the English
  question found the Bulgarian lecture and cited it.
- Not run: a deployed production build, sign-in with a session from before the better-auth update, the workbook
  parity comparison (no LibreOffice).

## SCI-03: written-out unit conversions

Branch `feat/sci-03-conversions` from `80514c2`. See the [review](audits/sci-03-unit-conversion-review.md).

- The user's local database, read only (39 calculators, 356 formulas, no page with calculator blocks): no formula has
  `%` followed by `+` or `-`, so math.js 15 changes none of them. No conversion goes the wrong way. Running the app's
  `checkCalculator` over all of them gave the same 5 `constant-input` findings as before and nothing new.
- The rule found one real error: a test fixture gave seconds the unit min. Fixed with an explicit `/ 60`.
- Unit tests for the rule: accepted conversions (`/ 3.6`, `* 1000 / 3600`, brackets), wrong way (`* 3.6`), unmatched
  (`/ 3.5`), physics mixed with a conversion (`-mu / (2 * r) * 1000000`), and no carry-over of a wrong scale.
- `pnpm lint`, `pnpm typecheck` and `pnpm docs:check` passed. `pnpm coverage` passed: packages 265 passed and 1 skipped
  (branches 83.89%, functions 94.18%, lines 95.3%), server 285 of 285, MCP 10 of 10.
- Browser: calculators spec 2 of 2, with the new message checked and a 360 px screenshot inspected. Full suite three
  runs: 90 of 91, 90 of 91 (plan-study timeouts, [TEST-01](known-issues.md); 3 of 3 alone), then 91 of 91.

## 3.5 Home requests

Branch `perf/home-requests` from `81d2360`. A new journey audit, `apps/web/tests/audit/home-requests.spec.ts`, builds
3 courses of 60 pages, 60 uploads, 30 calculators and 6 pinned formulas, and records Home's API requests, response
bodies and time to `data-ready`, five runs each, with empty reading history and with ten pages read.

- Before, a cold Home made 12 API requests: 60 kB, of which 21.6 kB were 100 page summaries (at most 6 shown),
  17 kB were 60 uploads (5 shown, up to 200 fetched) and 17 kB were every calculator (5 shown).
- Change: Home asks for 6 pages and 5 uploads (`/pages?limit=6`, `/files?limit=5`) under its own keys. The
  calculators stay a full list: the library then makes no request for them, and a lecture's tools reuse it.
- After: still 12 requests, 23.3 kB with empty history and 24.4 kB with history (from 59.2 and 60.3). Back within 15 s:
  0 requests before and after; after 16 s: 10 requests, 58.5 → 22.6 kB. Files (1 request, 14.2 kB) and the calculator
  library (2 requests, 12.9 kB) unchanged; no full list is cut.
- Time: back-to-back runs on the phone network (1.6 Mbit/s, 150 ms, 360 px, app code cached): 5,397–5,446 ms before,
  5,349–5,369 ms after; every run after was faster. Desktop cold visits took 0.8 to 1.1 s and shifted more between
  sessions than between versions, so no desktop difference is claimed. Sent (compressed) sizes were not measured:
  through the development proxy the browser reports none. Not measured on a production build.
- Bytes in the first run were wrong (`responseBodySize` through the proxy) and the first warm visit reloaded the app;
  both fixed in the audit before the numbers above.
- Screenshots at 1440 px (empty history) and 360 px (history) inspected: same sections, 6 pages, 5 uploads.
- `pnpm typecheck`, `pnpm lint` passed. Browser tests that open Home (11 files): 25 of 25.
