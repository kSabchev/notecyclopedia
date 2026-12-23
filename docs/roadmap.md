# Roadmap

Notecyclopedia is first a personal, self-paced study assistant for scientific lectures. Students upload and review
their material, break down difficult concepts, build calculators and worked examples, and use the app as a study guide.
Lecturer tools (especially test and exam-question creation) support that learning workflow; they do not turn the app
into a learning-management system. Use it personally first; prepare for a small group of colleagues later.

Every item follows the four rules in the [README](../README.md): help on request, tutor before solver, compute, don't
guess, and keep what you paid for. This file lists future work only; finished work is a line in [Done](#done)
and the [changelog](../CHANGELOG.md).

How each finished feature works is in the [user guide](guide.md).
## Recently finished

Phase 0 (audits and fixes, #64–#70), eight student features (#71–#75) and Phase 1, learning experience and
scientific quality (#76, #77), are in [Done](#done). The audit reports are in [audits](audits/); the checks
that were run are in the [verification log](verification-log.md).

## Next up

### Phase 2 — Adaptive and interactive learning

Students should be able to see what they have practised, identify a difficult concept,
choose what to study today and judge how much of an exam they have covered.
Each row is an independently testable PR.

**Order.** Status as of 23 December 2026; *built* means local on `feat/daily-recommendations`, not merged.

1. 2.1 progress, suggestions and backups of saved questions: built.
2. 2.1 practice problem results: next. Small, and makes calculator practice count in suggestions.
3. 2.3 guided intermediate answers, before 2.2: it joins pieces already merged (guided steps,
   common-mistake hints, practice problems).
4. 2.2 linked formulas, plots and examples.
5. 2.4 mock exams, in four steps, starting with one paid measurement of grading.
6. 2.4 adaptive revision plans, last: they use the difficulty that 2.1 and the mock exams record.

2.5 runs alongside. Decisions waiting on the user are in the [handoff](ai-handoff.md#decisions-needed-from-the-user).

#### 2.1 Learning progress and weak topics

Built on saved questions, their *Got it* rests, lecture links, plan tasks and exam scope, plus a record of
each rating ([ADR-007](decisions.md#adr-007-record-rating-attempts-per-course)), kept per course.
Progress shows trends and recurring mistakes within a course. It does not predict a grade.

| Deliverable | Status | Acceptance check |
| --- | --- | --- |
| Rating attempts | Built | Each confirmed *Got it* or *Not yet* adds an attempt with its course; changing it in the same round (since last shown, the same day in the student's time zone) replaces it and clearing it removes it. A classmate, a former member and a course pack never see them. No backfill. |
| Saved questions in backups | Built | A personal backup carries your saved questions with ratings and attempts; a restore keeps ratings, remaps attempts to the restored course and relinks copies of course questions without duplicates. A course pack carries none. |
| Daily study recommendations | Built | Shown when the student opens Home (top three) or Practise (up to five); never a notification, reminder or background job (see [Dropped](#dropped)). Picks from recurring mistakes, *Not yet*, *Got it* due again, not tried and, with an exam plan, lectures with no questions, closer exams first. Today's plan tasks stay in *Today's revision*. Each pick says why, starts practice and links to the lecture. With nothing rated, a first activity. Same data, same picks, no AI. |
| Personal progress by course and lecture | Built | On Practise for the chosen course: *Not yet*, *Got it*, not rated and recurring per lecture; recurring mistakes listed with their page; lectures never practised; a trend when both 14-day windows have 3 or more attempts. Only the student sees it; removing course access hides it. |
| Practice problem results | Planned | Each checked answer to a calculator practice problem is kept (calculator, course, lecture, right or wrong, time), personal like attempts. Suggestions and progress count a lecture's wrong answers. Needs a table and an ADR addendum; the numbers stay checked in the browser by the engine. |

Topic-level progress (by section heading rather than lecture) waits until students ask for it.

#### 2.2 Interactive scientific lectures

| Deliverable | Status | Acceptance check |
| --- | --- | --- |
| Linked formulas, plots and examples | Planned | Ask the student to predict a change, then let them vary one parameter and compare the computed result with the plot and explanation. An explicitly linked example opens with its own values and units. Reset restores the example and leaves saved calculator defaults intact. |

#### 2.3 Advanced worked examples

| Deliverable | Status | Acceptance check |
| --- | --- | --- |
| Guided intermediate answers | Planned | Students can request progressive hints or reveal the solution at any time. Check intermediate values, units and rounding with the existing engines. Explain a known mistake and offer another valid exercise with different inputs. A wrong intermediate answer is kept as a practice problem result. |

#### 2.4 Personalised exam preparation

Mock exams follow [ADR-008](decisions.md#adr-008-grade-mock-exams-with-ai-on-submit) and are built in this order:

| Step | Status | Acceptance check |
| --- | --- | --- |
| 1. Grading prompt and eval | Planned | A grading call with stand-in tests for its request contents, and a grading case in `pnpm evals` with a correct, a partly correct, a wrong and an off-topic answer. One real run, **only with the user's approval**, records the cost per question. Rough estimate, to be measured: about 2,000 input tokens per question with its source passage, so a 10-question attempt is roughly $0.05–0.12 depending on the model. |
| 2. Timed attempts | Planned | A student picks a course, exam scope and length; questions come from saved and course questions and past exam problems in scope. A timer runs; answers are typed and kept if the tab closes. The estimated cost (from step 1) shows before starting. A new personal table for attempts, in personal backups, never in packs. |
| 3. Grading on submit | Planned | One request per attempt, counted in the daily AI budget. The grader gets each question, its saved answer, the source passage (AI-visible pages only) and, for calculator problems, the engine's values; it does not compute numbers. *Correct*, *partly* or *incorrect* with one line of feedback, labelled AI-graded; the student can override. Never changes quiz self-ratings. A failed request keeps the answers and can be retried. |
| 4. Review | Planned | Missed questions by lecture, each opening its lecture section and offering practice; the attempt appears in progress, separately from self-ratings. |
| Adaptive revision plans | Planned, last | Show coverage of the selected exam scope, including gaps. Preview changes based on overdue work, recurring mistakes and mock exam results. Applying a suggestion respects available study time and preserves completed tasks. |

#### 2.5 Engineering quality

Run these alongside the student work, small and measurable. Details are in
[Engineering health](#engineering-health) and [Speed and upkeep](#speed-and-upkeep).

- **Query keys in one place:** started. The study screens use `apps/web/src/lib/queryKeys.ts`, so a rating
  refreshes stats, lists, suggestions and progress, and a plan change refreshes suggestions. Move other screens
  as they are touched.
- **Screens that say when they are ready**, starting with [TEST-01](known-issues.md): repeat runs, then
  explicit readiness checks.
- **Tests on every machine:** the shared tests ran on Windows on 23 December 2026 (202 passed, twice).
  Confirm on a second run under Application Control, then close the item or document WSL.
- **Formulas compiled once:** first compare representative formulas across the app, Python, HTML and
  Excel against independent references.
- **Structured logs** for failing workflows, without notes, answers or credentials.
- **Home order on phones:** at 360 px *Where was I* starts about 1,200 px down, below today's question and
  the suggestions. Home now shows three suggestions; whether to move *Where was I* up is a product decision
  (see the handoff).

Outside this phase: hosting, major refactors, workspace packages and subject packs, advanced lecturer
management and additional AI integrations.

In parallel, finish [physical phone verification](#writing-and-keeping-your-notes) when
Android and iOS devices are available. See the [handoff](ai-handoff.md#next-task) for the next task.

Write each new item with the learner's problem, the expected outcome, dependencies, scope and observable
acceptance checks, using the [student journey](product-principles.md#student-journey) and the
[interface checklist](design-system.md#review-a-changed-screen). Track progress in the [handoff](ai-handoff.md).

## Open work

### Writing and keeping your notes

- [ ] **Physical phone verification.** Install over HTTPS on Android and iOS. Check offline
      launch, browser and installed app storage, expiry after suspension, restart and removal.

### Engineering health

From an architecture review in December 2026: what keeps a growing app safe to change.

- [ ] **Tests that run on every machine:** on Windows with Application Control, vitest's native rollup module is
      blocked, so `@nc/shared` tests run only in CI. Document running them in WSL or Docker, or move them to the Node
      test runner the server uses. On 23 December 2026 they ran locally (202 passed); recheck before closing.
- [ ] **One API contract for the web app and the server:** `apps/web/src/lib/api.ts` (about 500 lines) is written by
      hand and typed by assumption, so a changed route fails only at runtime. Use the zod schemas in `@nc/shared` for
      responses too, or generate the client from the routes (ts-rest, or OpenAPI from zod).
- [ ] **Structured logs and error tracking:** the server logs with about 17 `console` calls. Use structured logs (pino)
      with a request id, and error tracking (Sentry or similar) for the web app and the server, so failures are seen
      without someone reporting them.
- [ ] **Evals for the features that need the database:** daily questions, topic hubs and chat (citing
      its sources, calling the calculator), with a seeded course in the test database.
- [ ] **Widget data as one attribute:** every widget kind's attributes must be declared on the one TipTap `Widget`
      node, or the editor drops them on load (the transfer radii nearly were). Store a widget's data as a single JSON
      attribute, or give each kind its own node.
- [ ] **Screens that say when they are ready:** a browser test failed in CI because it acted before a screen had
      loaded (#47). Give screens a loaded marker and make tests wait for it instead of for some element.
- [ ] **Query keys in one place:** TanStack Query keys are written inline about 130 times, and each feature adds more
      (the quiz added two); a small key factory makes invalidation safer. Do it before the API contract: it is small
      and touches the same code.
- [ ] **See which features are used:** private counts kept in the app (no outside analytics), so choices about depth
      and breadth rest on data.

### Speed and upkeep

- [ ] **Formulas compiled once:** a formula runs in math.js but is exported to Python, HTML and Excel, which could
      differ (`-x^2`, rounding); tests keep them equal. Compiling each formula once and running the compiled version
      would give one meaning and shrink the engine further, with math.js kept for the unit check.
- [ ] **Reading pages without TeX up front:** KaTeX (about 250 kB) loads with every page and with Home. Worth it only
      if first opening a page feels slow on a phone; formulas would show as text for a moment.
- [ ] Split `locales/en.ts` and `bg.ts` (about 1,100 lines each) by area if they become hard to edit.

### Reuse and modularity (deferred)

Most of Notecyclopedia is a general study system; the astrodynamics part (orbit maths and diagram, mission files,
presets, `show_orbit`, the μ check, the built-in useful links) is a smaller layer on top. These steps make the general
parts reusable and the field-specific parts pluggable.

Deferred until something outside the app needs them, such as the MCP server or a second subject: the calculator engine
is already split into modules inside `@nc/shared`, which gives most of the benefit now.

Until then, **import boundaries** checked by lint (calculator, orbit, document and study modules importing only what
they should) keep the later split cheap.

- [ ] Lint rules for the module boundaries inside `@nc/shared`.

**Workspace packages** (split from `@nc/shared`, not published), so a page that needs one part loads only that part and
the tree-shaking override in `apps/web/vite.config.ts` can go:

- [ ] `@nc/calc`: calculator specs, the restricted math.js evaluator, unit checks, step-by-step solutions and the
      exports. The most reusable piece, useful to any engineering course or tool.
- [ ] `@nc/doc`: the page document (block ids, terms, references, links, `docToText`), the math converter and
      `tidyLatex`, and the read-only renderer.
- [ ] `@nc/orbit`: orbit maths (Kepler propagation, J2 rates, ground track, sidereal time, transfers, mission files),
      with no dependencies.
- [ ] `@nc/orbit-view`: the React orbit diagram and the coastline map, on top of `@nc/orbit`.
- [ ] `@nc/study`: study scheduling (study days, catching up, fitting before the exam) and the plan file format.

**Subject packs:** everything field-specific behind one interface, so another field is added without touching the core.

- [ ] A pack declares its built-in constants and presets, extra page widgets, AI tools, calculator rules, useful links
      and a short domain note for the prompts.
- [ ] Astrodynamics becomes the first pack.

**Publishing, only if someone else needs it:**

- [ ] Publish `@nc/calc`, `@nc/orbit` and `@nc/orbit-view`, or build a standalone orbit viewer page.

## Later: hosting for others

Courses can already be shared between accounts on one server. Running it for classmates needs:

- [ ] Deployment (for example Railway or Fly with managed Postgres) and a storage interface for uploads (local disk or
      R2).
- [ ] A production Docker image with health checks, migrations run as a deploy step, and scheduled database backups
      (the in-app backup is per user, not disaster recovery).
- [ ] Password reset, email verification and account deletion.
- [ ] Rate limits on the AI, upload and MCP token routes (Better Auth covers sign-in), and security headers (CSP).
- [ ] Uploaded files (PDF, Office, zip, MATLAB, backups) parsed in a worker with memory and time limits, not in the
      server process.
- [ ] Kept AI results in Postgres with an expiry instead of in memory, so restarts and more than one server keep them.

Then, for teaching with it:

- [ ] **Checking submitted answers:** students submit answers to a problem set, and the assistant sees them checked
      with the calculator's exact answer and the unit checks (no AI). Needs consent and a clear privacy note.
- [ ] **What students ask about:** the pages of a shared course that students ask the tutor about most, anonymised and
      only for students who opt in, so a professor sees which parts need more explanation.

## Dropped

- Question banks generated after every save, FSRS scheduling and a scheduled daily quiz: they turn the tool into
  homework and spend credits in the background. Daily questions are made only when you ask.

## Done

| Phase | What it brought |
|---|---|
| Groundwork ([#1](https://github.com/kSabchev/notecyclopedia/pull/1)–[#6](https://github.com/kSabchev/notecyclopedia/pull/6)) | CI, PDF articles, Claude usage admin, the visual calculator editor, course constants, portable formulas, Review & polish |
| Milestone 0: foundations ([#7](https://github.com/kSabchev/notecyclopedia/pull/7)) | Retrieval by any word, stable formula ids, background indexing, the daily AI budget, prompt caching, revision history |
| Milestone 1: widget blocks ([#8](https://github.com/kSabchev/notecyclopedia/pull/8), [#10](https://github.com/kSabchev/notecyclopedia/pull/10)) | Calculator, plot and image blocks; calculator theory, step-by-step solutions and Excel export |
| Milestone 2: orbit diagram ([#9](https://github.com/kSabchev/notecyclopedia/pull/9)) | Kepler orbits in the plane and in 3D, presets, GMAT and FreeFlyer previews, `show_orbit` |
| Milestone 3: tutor ([#12](https://github.com/kSabchev/notecyclopedia/pull/12)) | Tutor and Check my working, calculator tools in chat, a model per feature, cost per answer |
| Course structure ([#13](https://github.com/kSabchev/notecyclopedia/pull/13)) | Course sections, formulas by course, headings as terms, references, topic hubs |
| Milestone 4: daily questions ([#14](https://github.com/kSabchev/notecyclopedia/pull/14)) | Today's question, expansions, questions on demand and by day |
| Milestone 5: orbit speeds and physics ([#15](https://github.com/kSabchev/notecyclopedia/pull/15)) | Speeds to scale, a simulated clock, J2 drift, ground tracks with coastlines |
| Milestone 6: help where you read ([#16](https://github.com/kSabchev/notecyclopedia/pull/16)) | Explain from a selection, Save to page, formula cards, backlinks |
| Milestone 7: performance ([#17](https://github.com/kSabchev/notecyclopedia/pull/17)) | A reader without the editor, indexed search, stopping unread answers, caching across updates |
| Milestone 8: study companion ([#18](https://github.com/kSabchev/notecyclopedia/pull/18)) | Where was I, exam prep plans, Check my understanding |
| Lectures and links ([#19](https://github.com/kSabchev/notecyclopedia/pull/19)) | Original lectures, the Lectures tab, views by lecture, useful links |
| Small fixes ([#20](https://github.com/kSabchev/notecyclopedia/pull/20)) | Upload search and paging, the backup reminder, μ as a calculator constant |
| Calculator library ([#21](https://github.com/kSabchev/notecyclopedia/pull/21)) | Personal calculators with a course tag, archive, duplicate, Rework with AI |
| Connected navigation ([#22](https://github.com/kSabchev/notecyclopedia/pull/22)) | Tasks, lectures, calculators and courses linked to each other |
| Readable math ([#23](https://github.com/kSabchev/notecyclopedia/pull/23)) | Inline math, one converter for AI text, the LaTeX tidy-up, Tidy formulas |
| Reuse, step 1 ([#24](https://github.com/kSabchev/notecyclopedia/pull/24)–[#28](https://github.com/kSabchev/notecyclopedia/pull/28)) | `callTool` and the prompts module, UI text per language, large files split with shared helpers, tests by area with coverage minimums in CI |
| Documentation ([#29](https://github.com/kSabchev/notecyclopedia/pull/29)–[#31](https://github.com/kSabchev/notecyclopedia/pull/31)) | A short README with the guide, configuration, development and roadmap in `docs/`, screenshots, the MIT licence |
| Polish ([#32](https://github.com/kSabchev/notecyclopedia/pull/32)–[#34](https://github.com/kSabchev/notecyclopedia/pull/34)) | Loading, error and not-found screens, toasts and confirm dialogs, the offline notice, AI tool activity, spinners only on the working row, Review & polish by section with both versions aligned |
| Real Claude ([#35](https://github.com/kSabchev/notecyclopedia/pull/35)) | One session against real Claude: prompt caching that pays off, numbers from calculators in chat, stopped answers counted, display math as formula blocks |
| Practice problems ([#36](https://github.com/kSabchev/notecyclopedia/pull/36)) | A problem like this one under every calculator, with new numbers, answers checked and the solution on request, no AI |
| Phone width ([#37](https://github.com/kSabchev/notecyclopedia/pull/37)) | The reading view, Lectures, calculators with practice, exam plans and Home at 360–400 px: nothing scrolls sideways, long names wrap, formulas keep their width, icon-only header and symbols buttons |
| Problem sets ([#38](https://github.com/kSabchev/notecyclopedia/pull/38)) | Variants from calculators per group or per student, printable problem sheets and a separate answer key with the steps, fixed by a set code, no AI; every Claude operation named on the usage page |
| Course overview ([#39](https://github.com/kSabchev/notecyclopedia/pull/39)) | A course at a glance without AI: Start here, each lecture's concepts with a one-line definition, formulas and calculator notation, at three levels; key-concept stars, prompts for unlabelled formulas, printable as the formula sheet |
| AI summaries ([#40](https://github.com/kSabchev/notecyclopedia/pull/40)) | A gist and key points for the course and each lecture in the overview, on request, from its outline on Haiku; kept for the course, marked out of date when the pages change, free to ask again until then |
| Lecture-aware plans ([#41](https://github.com/kSabchev/notecyclopedia/pull/41)) | Exam scope and confidence set a lecture at a time, plans that go through the lectures in order, and each task's lecture opening in the course overview |
| MCP server, step 1 ([#42](https://github.com/kSabchev/notecyclopedia/pull/42)) | Read-only personal access tokens (Profile), and an MCP server for Claude Desktop and Claude Code: search, pages, overview, formulas, today's revision, calculators run exactly and practice problems; pages hidden from AI stay hidden, also from AI summaries |
| MATLAB uploads ([#43](https://github.com/kSabchev/notecyclopedia/pull/43)) | `.m`, `.mlx` and `.mat` files indexed for search (read, never run), and wiki articles from any document or MATLAB script, not only PDFs |
| MCP server, step 2 ([#44](https://github.com/kSabchev/notecyclopedia/pull/44)) | Tokens that may save: Claude adds to a page (a new revision named after the token, undone from History), creates pages, saves checked calculators and ticks off plan tasks, never deleting; `show_orbit` with key numbers and a viewer link |
| Calculators from Claude ([#45](https://github.com/kSabchev/notecyclopedia/pull/45)) | Claude fixes, renames, retags and archives your calculators in place instead of saving copies (no deleting; the old definition comes back in its answer); created and modified dates on each calculator; Claude Desktop setup by opening the config file |
| Lighter screens ([#46](https://github.com/kSabchev/notecyclopedia/pull/46)) | The editor and the Markdown renderer load only when used: Files opens with 22 kB instead of 694 kB, Home with 272 kB instead of 654 kB; `Wiki.tsx`, `PageView.tsx`, `Files.tsx`, `routes/pages.ts` and the MCP tools split into smaller files |
| Kept AI results and small fixes ([#47](https://github.com/kSabchev/notecyclopedia/pull/47)) | Page reviews, calculator checks and reworks, topic hubs and article drafts kept for 15 minutes: asking again shows the kept result (no credits) with **Generate again**; uploads show the articles made from them; calculators saved from AI answers keep their course, lecture and page |
| Transfer diagram ([#48](https://github.com/kSabchev/notecyclopedia/pull/48)) | Hohmann transfers between circular orbits as a page block and at `/transfer`: to scale, flown on a simulated clock with both burns and the phase angle for meeting a target, with the same numbers as the Hohmann calculator |
| TLE import and transfers from Claude ([#49](https://github.com/kSabchev/notecyclopedia/pull/49)) | Paste a TLE in the orbit viewer to see the satellite's orbit and ground track from its epoch (checksums checked); `show_transfer` for the tutor and the MCP server, and `show_orbit` in the MCP server also takes a TLE |
| Claude skills ([#50](https://github.com/kSabchev/notecyclopedia/pull/50)) | Skills for Claude Desktop and Claude Code that teach the calculator JSON, the math style and the exam plan file; their examples are checked by the app's own checks; `pnpm skills:pack` zips them for upload |
| Smaller calculator engine ([#51](https://github.com/kSabchev/notecyclopedia/pull/51)) | math.js built from only the parsing, units, operators and functions calculators use: the calculator bundle from 181 kB to 94 kB gzipped, the MCP server from 1.4 MB to 0.8 MB; a test runs every supported operator and function against the exported JavaScript |
| Lecture card actions ([#53](https://github.com/kSabchev/notecyclopedia/pull/53)) | *Article from the original* drafts a lecture's wiki article from its upload (drafts now get 32,000 output tokens, streamed, so long PDFs no longer stop halfway); *Quiz me on this lecture* asks three to five questions over the lecture's pages shared with AI, only when clicked |
| Question bank and Quiz practice ([#54](https://github.com/kSabchev/notecyclopedia/pull/54)) | Lecture quiz questions are saved and practised first at no AI cost (*Not yet* first, *Got it* rests 14 days); new ones go to the least-asked sections with the earlier questions shown to Claude; *Quiz practice* in Exam prep lists, filters, searches and deletes them and gives rounds without AI |
| Prompt evals, long files and PDF pages ([#57](https://github.com/kSabchev/notecyclopedia/pull/57)) | `pnpm evals` runs 8 features' real prompts against the API and checks the answers (about $0.07); articles from files over 60,000 characters are drafted in up to 8 parts after the user accepts the parts and cost; a PDF's pages can be chosen ("20-35, 37-42") |
| Plans to study from ([#58](https://github.com/kSabchev/notecyclopedia/pull/58)) | Each plan day shows its lectures with the original, pages and example problems; minutes per task and each day's load against the minutes a day; *Quiz me on this* and *Ask the tutor* on tasks; the plan call also gets each page's minutes, *Not yet* questions, tutor questions and when it was last opened; an exam-plan eval |
| One place to practise ([#59](https://github.com/kSabchev/notecyclopedia/pull/59)) | *Practise* in the sidebar holds today's question, practice problems from the course's calculators and the saved questions; daily questions join the question bank with *Got it* / *Not yet*, so rounds and plans count them |
| Past exams ([#60](https://github.com/kSabchev/notecyclopedia/pull/60)) | A past exam with its upload and problems tagged by lecture and example problem, each student linking their own calculator; Exam prep shows which lectures past exams drew on most (no AI), plan requests count it, and past exams are in the backup |
| Rests, Home count, lecture cards ([#61](https://github.com/kSabchev/notecyclopedia/pull/61)) | *Got it* rests 3, 7, 14, then 30 days as a question is known again; a quiet count of questions to revisit on Home; lecture cards with their actions in one row and long lists folded |
| Course packs ([#62](https://github.com/kSabchev/notecyclopedia/pull/62)) | A course without personal data for students to import as their own copy: pages as they are now, lecture originals and the images pages show, optionally the uploads articles were drafted from, constants, past exams and the course's calculators |
| Shared question sets ([#63](https://github.com/kSabchev/notecyclopedia/pull/63)) | Editors share a saved question or write one for a course page; every member practises their own copy with their own ratings; edits reach every copy, removal leaves copies as personal questions; course packs carry them |
| Phase 0 audits ([#64](https://github.com/kSabchev/notecyclopedia/pull/64), [#65](https://github.com/kSabchev/notecyclopedia/pull/65)) | The [baseline audit](audits/phase-0-baseline-audit.md), the [authorization review](audits/phase-0-authorization-review.md) and a student-first roadmap |
| Phase 0 access fixes ([#66](https://github.com/kSabchev/notecyclopedia/pull/66)–[#69](https://github.com/kSabchev/notecyclopedia/pull/69)) | Hidden pages kept out of AI prompts, private calculators out of search, shared plans checked against membership, uploads authorised before disk writes (F-01 to F-04); project standards for agents |
| Phase 0 first-course fixes ([#70](https://github.com/kSabchev/notecyclopedia/pull/70)) | Six [student audit](audits/phase-0-student-ux.md) findings: first upload, reference targets on phones, wide formulas, practice versus calculator results, empty lecture cards, the symbols shortcut |
| Student features ([#71](https://github.com/kSabchev/notecyclopedia/pull/71)–[#75](https://github.com/kSabchev/notecyclopedia/pull/75)) | *Builds on* prerequisites, step-through solutions, common-mistake hints, printable handouts, notation comparison, Markdown and BibTeX export, a readable notes ZIP, offline reading and phone installation |
| Phase 1 learning quality ([#76](https://github.com/kSabchev/notecyclopedia/pull/76), [#77](https://github.com/kSabchev/notecyclopedia/pull/77)) | Three [journey audit](audits/phase-1-student-ux.md) fixes, range and unit-scale warnings from the [scientific audit](audits/phase-1-scientific-audit.md), guided steps in lecture calculators, presentation mode, a faster upload test fixture |
