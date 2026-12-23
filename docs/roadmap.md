# Roadmap

Notecyclopedia is first a personal, self-paced study assistant for scientific lectures. Students upload and review
their material, break down difficult concepts, build calculators and worked examples, and use the app as a study guide.
Lecturer tools (especially test and exam-question creation) support that learning workflow; they do not turn the app
into a learning-management system. Use it personally first; prepare for a small group of colleagues later.

Every item follows the four rules in the [README](../README.md): help on request, tutor before solver, compute, don't
guess, and keep what you paid for. The [Phase 0 baseline audit](phase-0-baseline-audit.md) records the current
repository state and the risks to address.

How each finished feature works is in the [user guide](guide.md).

## Phase 0 priorities

The [authorization findings](phase-0-authorization-review.md) F-01 through F-04 have merged fixes.
[PR #70](https://github.com/kSabchev/notecyclopedia/pull/70) fixed all six [student audit findings](phase-0-student-ux.md).

Phase 0 is complete. The [student feature checks](#student-feature-acceptance-checks)
below cover the eight follow-up features delivered in PRs #71–75.

## Phase 1 — Learning experience and scientific quality

Phase 1 merged in [PR #76](https://github.com/kSabchev/notecyclopedia/pull/76) and
[PR #77](https://github.com/kSabchev/notecyclopedia/pull/77). See the
[verification record](ai-handoff.md#phase-1-verification-and-presentation-local).

1. **[Student journey audit](phase-1-student-ux.md).** The desktop and 360 px journeys
   reached export. [PR #76](https://github.com/kSabchev/notecyclopedia/pull/76) merged
   quiz visibility, lecture retries and upload confirmation.
2. **Check scientific correctness** against [scientific standards](scientific-standards.md).
   Verify representative results independently, including units, assumptions, rounding
   and invalid inputs. The [scientific audit](phase-1-scientific-audit.md) covers circular
   speed, unit scale and chained projectile calculations. Native Excel recalculation
   passed for all six reference cases.
3. **Connect calculators and worked examples.** Use audit findings to prioritise gaps in
   carrying values, units and explanations between a lecture and a worked solution.
   The embedded lecture calculator shows guided steps for the student's current inputs.
   Values mentioned in lecture text still require manual entry.
4. **Review exam preparation end to end.** Check whether a student can identify a weak
   topic, practise it, see progress and return to the relevant lecture.
   Local walkthrough covered **To revisit**, rating recovery and lecture links from saved answers.
5. **Address measured reliability and performance issues.** Start with reproducible
   failures and compare timings before and after each change. Batching the 51-file
   browser fixture reduced median test duration from 41.1 s to 9.3 s locally.
6. **[Presentation mode](guide.md#present-a-page)** supports larger
   text, live diagrams and a fallback when fullscreen is unavailable.

## Next up

### Phase 2 — Adaptive and interactive learning

Students should be able to see what they have practised, identify a difficult concept,
choose what to study today and judge how much of an exam they have covered.
The following work is planned. Each row is a proposed independently testable PR.

#### 2.1 Learning progress and weak topics

Start by auditing saved quiz ratings, practice attempts, lecture links and exam scope.
Document which records persist, who can see them and what they can establish.
Prefer existing data and routes. A current self-rating alone cannot establish a history
of recurring mistakes or predict an exam grade.

| Deliverable | Acceptance check |
| --- | --- |
| Personal progress by course, lecture and topic | A student can find questions marked **Not yet**, follow one to its source and see the count change after a confirmed rating. Distinguish unattempted material from mistakes. Show recurring mistakes only where repeated attempts are recorded. |
| Daily study recommendations | A student sees why an overdue or difficult topic was selected, starts practice and returns to the lecture. With no history, offer a first activity. Identical inputs give the same recommendation without an AI call. |

Use synthetic accounts to verify that classmates cannot see each other's progress
and that removing course access also removes its recommendations and metadata.

#### 2.2 Interactive scientific lectures

| Deliverable | Acceptance check |
| --- | --- |
| Linked formulas, plots and examples | Ask the student to predict a change, then let them vary one parameter and compare the computed result with the plot and explanation. An explicitly linked example opens with its own values and units. Reset restores the example and leaves saved calculator defaults intact. |

#### 2.3 Advanced worked examples

| Deliverable | Acceptance check |
| --- | --- |
| Guided intermediate answers | Students can request progressive hints or reveal the solution at any time. Check intermediate values, units and rounding with the existing engines. Explain a known mistake and offer another valid exercise with different inputs. |

#### 2.4 Personalised exam preparation

| Deliverable | Acceptance check |
| --- | --- |
| Adaptive revision plans | Show coverage of the selected exam scope, including gaps. Preview changes based on overdue work and demonstrated difficulty. Applying a suggestion respects available study time and preserves completed tasks. |
| Timed mock exams and review | A student can finish a timed attempt, review missed questions by topic, open the relevant lecture section and practise a similar problem. Keep the attempt result separate from self-ratings. |

#### 2.5 Engineering quality

Run these checks alongside the student work. Keep each improvement small and measurable.

- Investigate [TEST-01](known-issues.md) with repeat runs and explicit screen readiness checks.
- Centralise query keys as progress screens are touched. Verify rating updates refresh all affected views.
- Compare representative formulas across the app, Python, HTML and Excel using independent references.
- Add structured error logging for failing workflows without recording notes, answers or credentials.
- Keep hosting, major refactors, standalone packages, advanced lecturer management and
  additional AI integrations outside this phase.

In parallel, finish [physical phone verification](#writing-and-keeping-your-notes) when
Android and iOS devices are available. See the [handoff](ai-handoff.md#next-task) for the next task.

New screens are checked at phone width (360 px) as they are added: `tests/e2e/phone-width.spec.ts` shows how. Heavy
parts (the editor, the Markdown renderer) load only on the screens that use them; check the route bundles with
`vite build --manifest` when adding a large dependency.

Workspace packages and subject packs wait until something outside the app needs them; hosting comes later.

**Depth before breadth.** The app already covers a lot. Before adding new areas, the daily path (open a page, revise,
practise) should be excellent, and the [engineering health](#engineering-health) items below keep the existing
features cheap to maintain.

## Student feature acceptance checks

Use the [student journey](product-principles.md#student-journey)
and [interface checklist](design-system.md#review-a-changed-screen) when reviewing them.

### Prerequisites on a page

Students should be able to revisit an unfamiliar concept without losing their reading position.

The [Builds on implementation](guide.md#terms-and-references) merged in [#71](https://github.com/kSabchev/notecyclopedia/pull/71).

- [x] Use existing page references. Omit inaccessible targets, duplicates and self-links.
- [x] Open a prerequisite and return to the original passage on desktop and phone.
- [x] Keep the reading view uncluttered when no prerequisites exist. Require no model call.

### Step-through worked examples

Students should be able to explain each intermediate calculation before revealing the next one.

The [calculator walkthrough](guide.md#calculators) merged in [#71](https://github.com/kSabchev/notecyclopedia/pull/71).

- [x] Reuse calculator outputs in dependency order. Show each step's purpose, substituted values and units.
- [x] Allow back, next and reveal-all actions. Recompute affected steps when an input changes.
- [x] Match the engine's result, explain invalid inputs and work at 360 px without AI.

### Common-mistakes notes

Students should understand why a specific step was incorrect and how to retry it.

Calculator practice covers sign errors and factors of 1,000. Page editors can describe one error
and supply a hint for an explicit Check my working request. Both merged in [#72](https://github.com/kSabchev/notecyclopedia/pull/72).

- [x] Associate a hand-written explanation with the relevant page or calculator and mistake.
- [x] Show the explanation for a matching mistake and suppress it for a correct or unrelated answer.
- [x] Respect existing edit permissions and avoid an additional model request.

### Printable handouts

Students need readable lecture pages offline. Lecturers need a copy they can distribute
without exposing their current practice answers. Use the existing browser print workflow.

- [x] Print or save a PDF from the reader without navigation, revision controls or the AI sidebar.
- [x] Preserve the title, lecture context, code, figures, captions and equations in either theme.
- [x] Label interactive content and exclude live inputs. Keep existing print workflows intact.

### Notation consistency check

Students need to know when two lectures use a symbol differently before substituting numbers.
Use the course overview's existing data and keep the comparison optional.

- [x] Compare labels and specified units for the same symbol across numbered lectures.
- [x] Show wording differences under repeated headings with links to the original passages.
- [x] Use only the reader's active course calculators. Keep suggestions off printed sheets.

### Single-page Markdown export

Students should be able to reuse a saved lecture in a report without retyping the equations.

- [x] Download editable Markdown with inline and display LaTeX from the reader.
- [x] Keep headings, lists, callouts, code, captions and links to the original sources.
- [x] Exclude editor-only metadata and live widget state. Keep existing access checks on links.

### Reference lists from uploads

Students preparing reports need a starting list of the lecture files they consulted.

- [x] Include attachments, article sources and lecture originals once each within the page's course.
- [x] Offer copyable text and BibTeX without inferring authorship or publication dates.
- [x] Check current page access and omit storage paths and unrelated course files.

### Readable export of all notes

Students should be able to keep reading their course materials outside the application.

The [readable ZIP](guide.md#backup) merged in [#75](https://github.com/kSabchev/notecyclopedia/pull/75).

- [x] Group current pages by course with a Markdown index, local links and embedded images.
- [x] Respect current membership and exclude unrelated files and historical revisions.
- [x] Preserve the restore archive format and backup reminder.

For later items record the learner's problem, expected outcome, dependencies, scope and observable
acceptance checks. Track implementation state in the [handoff](ai-handoff.md).

## Who it helps

These workflows guide the review of existing features and future work.

- **A new student** meeting the subject: the course overview (done), prerequisites on a page, step-through worked
  examples and course packs.
- **A student revising for exams:** plans to study from (each day's lecture, one-click actions, time per task),
  plans that use your quiz results, one place to practise, past exams, and offline reading on a phone.
- **A graduating student** (finals, thesis): AI summaries, lecture-aware plans, time per task, past exams,
  page export to LaTeX or Markdown, a reference list from uploads, and a readable export of
  all notes.
- **A teaching assistant** (seminars, grading): printable handouts, common-mistakes notes, and (once hosted) checks of
  submitted answers.
- **A professor** (course owner): course packs with shared question sets, printable handouts, presentation mode, the
  notation consistency check, and (once hosted) which pages students ask about most.

## Feature checklist

### Lectures and exam prep

- [x] **Article from the original:** on a lecture card whose original has no article yet. Long lectures failed because
      drafts stopped at 8,192 output tokens; they now have 32,000 (streamed), a forced tool call and room for 400
      blocks, and ask for an article rather than a transcript.
- [x] **Articles from very long files:** sources over 60,000 characters are drafted in up to 8 parts, one request
      each, after the user accepts the number of parts and the estimated cost; each part continues after the earlier
      parts' headings, and the parts are joined into one draft. A PDF's pages can be chosen ("20-35, 37-42", "20-").
- [x] ***Quiz me on this lecture*** on a lecture card: three to five questions over the lecture's pages shared with AI,
      only when clicked, with answers hidden until shown.
- [x] **Question bank for lecture quizzes:** questions are saved; saved ones are practised first at no cost; new ones go
      to the least-asked sections, with the earlier questions shown to Claude; *Got it* / *Not yet* under each answer.
- [x] **Quiz practice in Exam prep:** the question bank by course and lecture (to revisit, not rated, got it, all) with
      search, practice rounds without AI (mixed or one lecture), deleting a bad question, and *Practise* on plan tasks
      and lecture cards.
- [x] **Quiz questions whose notes changed:** each question keeps a fingerprint of its section's text; when the
      section is edited, the question says *Notes changed since* in rounds and in the list.
- [x] **Longer rests for questions you know:** *Got it* rests 3, then 7, 14 and 30 days as it is confirmed again,
      instead of always 14. Still only when you practise: no schedule and no reminders (see [Dropped](#dropped)).
- [x] **Each day's lecture in a plan:** show it with its original, pages and example problems (plans already go
      lecture by lecture, [#41](https://github.com/kSabchev/notecyclopedia/pull/41)).
- [x] **Use what the app knows** when proposing a plan: your *Not yet* quiz questions by lecture, pages you asked about
      most and pages you barely opened go into the same call, at no extra cost.
- [x] **Time per task:** estimate minutes from a page's length and formulas, and show each day's load against the
      minutes a day.
- [x] **One-click task actions:** tasks open their page; *Practise* when the lecture has saved questions, *Quiz me on
      this* when it has none yet, and *Ask the tutor* with the page as the source; AI only when clicked.
- [x] **Past exams:** a past exam with its upload, each problem tagged with its lecture and an example problem, and
      your own calculator linked to it; Exam prep shows which lectures past exams drew on most (no AI), and plans
      count it.
- [x] **Prerequisites on a page:** "builds on…", from the page's existing references, so a newcomer knows what to read
      first.

### Practice and teaching

- [x] **Step-through worked examples:** a calculator's step-by-step solution shown one step at a time, with each step's
      numbers filled in, so a newcomer can follow the method before trying it.
- [x] **Common-mistakes notes:** hand-written hints in calculator practice (no AI) and page-based
      Check my working (no additional model request).
- [x] **Notation consistency check:** across a course's lectures, a symbol used with two meanings or two units, or a
      term defined in one lecture and used differently in another (no AI; built on the overview's notation).
- [x] **Presentation mode:** a page in full screen with large type and live orbit diagrams, so notes double as slides.
- [x] **Printable handouts:** a page as clean print or PDF output, like the problem sets and the overview.
- [x] **Course packs:** a course exported without personal data, for students to import as their own copy (built on
      backup): lecture originals and the images pages show, optionally the uploads articles were drafted from.
- [x] **Shared question sets:** an editor picks good questions from their quiz bank (or writes them) and adds them to
      the course, so every student practises checked questions at no AI cost; they travel in course packs. Personal
      ratings stay personal.

### Design and navigation

From the same review: the study features grew one at a time, and now meet in several places.

- [x] **One place to practise:** *Practise* in the sidebar holds today's question, the course's practice problems and
      the question bank (rounds, filters, search); daily questions join the bank with the same *Got it* / *Not yet*,
      so plans and rounds count them.
- [x] **Lean lecture cards:** a card now holds the original, its article, the quiz, pages, problems, calculators and
      tasks. Keep the actions in one row and fold the lists after a few items, checked at phone width.
- [x] **A quiet "to revisit" count on Home:** how many saved questions are marked *Not yet*, linking to practice. A
      count, not a reminder.

### Writing and keeping your notes

- [x] **Page export to LaTeX or Markdown,** formulas intact, as the start of a thesis chapter or a report.
- [x] **Reference list from uploads:** the sources a page cites (its uploads and originals), as a list to paste into a
      thesis, and as BibTeX.
- [x] **Offline reader and installation support.** Up to five recent pages remain readable in
      an open tab. One [trusted-device copy](guide.md#save-one-lesson-on-a-trusted-device)
      can reopen offline for up to 24 hours. Chromium launch and restart checks passed.
- [ ] **Physical phone verification.** Install over HTTPS on Android and iOS. Check offline
      launch, browser and installed app storage, expiry after suspension, restart and removal.
- [x] **[Readable export of all notes](#readable-export-of-all-notes).** Download Markdown
      and referenced images separately from the restore archive.

### Claude outside the app

Still on request, with numbers still from your calculators. Work done in Claude Desktop or Claude Code uses your Claude
plan, not the app's API credits, so everyday questions about your notes cost the app nothing.

- [x] **An MCP server for your own data, step 1:** read-only access tokens, note search, pages, the course overview,
      formulas, today's revision, `find_calculators`, `run_calculator` and practice problems
      ([guide](guide.md#claude-desktop-and-claude-code-mcp)).
- [x] **Step 2:** tokens that may save (**Read and save**): add to a page as a new revision, create a page, save a
      calculator, tick off a task; `show_orbit` with the orbit's key numbers and a link to the orbit viewer. A remote
      endpoint (for claude.ai) comes with hosting.
- [x] **Step 3:** change, rename, retag and archive calculators in place (never delete), with created and modified
      dates ([#45](https://github.com/kSabchev/notecyclopedia/pull/45)).
- [x] **Claude skills** for the calculator JSON, the math style and the exam-plan file, so calculators and plans
      written outside the app import cleanly ([MCP guide](mcp.md#optional-add-the-claude-skills)).

### Engineering health

From an architecture review in December 2026: what keeps a growing app safe to change.

- [x] **Pending-migration check:** the server does not apply migrations, so after pulling a branch with one its new
      routes failed with server errors until `pnpm db:migrate` ran. At start it now names the missing migrations;
      applying them stays a separate step.
- [x] **One real run after an AI change:** the long-PDF article fix was tested only against a stand-in for Claude.
      The real run found that forcing the tool call (`tool_choice` "tool") is a 400 on current models, so every
      article draft failed; it now asks for the tool by name. Run again, the gravity-assist PDF that stopped at 8,192
      output tokens gave a 76-block article in 7,855 (about $0.10). Do one real run after every change to how a
      feature calls Claude.
- [ ] **Tests that run on every machine:** on Windows with Application Control, vitest's native rollup module is
      blocked, so `@nc/shared` tests run only in CI. Document running them in WSL or Docker, or move them to the Node
      test runner the server uses.
- [ ] **One API contract for the web app and the server:** `apps/web/src/lib/api.ts` (about 500 lines) is written by
      hand and typed by assumption, so a changed route fails only at runtime. Use the zod schemas in `@nc/shared` for
      responses too, or generate the client from the routes (ts-rest, or OpenAPI from zod).
- [ ] **Structured logs and error tracking:** the server logs with about 17 `console` calls. Use structured logs (pino)
      with a request id, and error tracking (Sentry or similar) for the web app and the server, so failures are seen
      without someone reporting them.
- [x] **Prompt evals:** `pnpm evals --run` sends fixed inputs through the real prompts to the real API and checks the
      answers (formulas, the right number from a calculator, the notes' language, the math style, no repeated quiz
      question); about $0.07 a run, on request ([development guide](development.md#prompt-evals)).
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

- [x] **A smaller calculator engine:** math.js is built from only what calculators use instead of `create(all)`: the
      calculator bundle went from 642 kB (181 kB gzipped) to 339 kB (94 kB), and the MCP server from 1.4 MB to 0.8 MB.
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
| 0 Foundations ([#7](https://github.com/kSabchev/notecyclopedia/pull/7)) | Retrieval by any word, stable formula ids, background indexing, the daily AI budget, prompt caching, revision history |
| 1 Widget blocks ([#8](https://github.com/kSabchev/notecyclopedia/pull/8), [#10](https://github.com/kSabchev/notecyclopedia/pull/10)) | Calculator, plot and image blocks; calculator theory, step-by-step solutions and Excel export |
| 2 Orbit diagram ([#9](https://github.com/kSabchev/notecyclopedia/pull/9)) | Kepler orbits in the plane and in 3D, presets, GMAT and FreeFlyer previews, `show_orbit` |
| 3 Tutor ([#12](https://github.com/kSabchev/notecyclopedia/pull/12)) | Tutor and Check my working, calculator tools in chat, a model per feature, cost per answer |
| Course structure ([#13](https://github.com/kSabchev/notecyclopedia/pull/13)) | Course sections, formulas by course, headings as terms, references, topic hubs |
| 4 Daily questions ([#14](https://github.com/kSabchev/notecyclopedia/pull/14)) | Today's question, expansions, questions on demand and by day |
| 5 Orbit speeds and physics ([#15](https://github.com/kSabchev/notecyclopedia/pull/15)) | Speeds to scale, a simulated clock, J2 drift, ground tracks with coastlines |
| 6 Help where you read ([#16](https://github.com/kSabchev/notecyclopedia/pull/16)) | Explain from a selection, Save to page, formula cards, backlinks |
| 7 Performance ([#17](https://github.com/kSabchev/notecyclopedia/pull/17)) | A reader without the editor, indexed search, stopping unread answers, caching across updates |
| 8 Study companion ([#18](https://github.com/kSabchev/notecyclopedia/pull/18)) | Where was I, exam prep plans, Check my understanding |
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
