# Changelog

Record user-visible changes under Unreleased when integrated. At release, move those entries under
the actual version and date. Include migration or compatibility steps when relevant.
Track local work in the [handoff](docs/ai-handoff.md).

## Unreleased

Changes merged into `main` since 21 December 2026. Earlier milestones are in the
[roadmap](docs/roadmap.md#done).

### Upgrade steps

- Run `pnpm db:migrate` for `0034_course_questions` ([#63](https://github.com/kSabchev/notecyclopedia/pull/63))
  `0035_quiz_attempts` (daily suggestions), `0036_practice_results` (practice problem results),
  `0037_mock_exams` (mock exams), `0038_plan_scope` (the exam scope of a plan), `0039_feature_usage` (usage counts), `0040_past_exam_text` (the text
  of past exam problems) and `0041_reading_place` (where you were reading a page).
- Run `pnpm install` for the dependency security updates: `pnpm audit` reports no known vulnerabilities. math.js 15,
  zod 4 and Vitest 4 are new major versions; multer, Express's body-parser, better-auth, KaTeX, Vite, hono, seroval and
  cross-spawn are updates within theirs. Overrides in `pnpm-workspace.yaml` give Markdown math the app's own KaTeX
  0.19 and move parse5, minimatch and drizzle-kit's esbuild past their flaws.
- Calculators: a formula with `%` followed directly by `+` or `-` now gives another value (`5% + 1` is the remainder
  of 5 divided by 1). *Automatic checks* points out each one; see the
  [ADR-010 addendum](docs/decisions.md#adr-010-one-meaning-for-a-formula).
- Invalid requests: the `issues` of a 400 answer, and the problems sent back to Claude for a retry, use zod 4's wording
  (`Invalid input: expected string, received number` rather than `Expected string, received number`).
- Use pnpm 12 (`packageManager` in `package.json` is `pnpm@12.31.0`), then run `pnpm install`. Install scripts run
  only for the packages listed under `allowBuilds` in `pnpm-workspace.yaml`.
- Run `pnpm install`: the shared code is now several packages. `pnpm --filter @nc/shared test` is now
  `pnpm test:packages`.
- Calculators: a formula using `deg` outside a trigonometric function, `%` with negative numbers or zero, or rounding
  a half can show another value than before, or an error where part of it has no value. See
  [ADR-010](docs/decisions.md#adr-010-one-meaning-for-a-formula).
- Uploads send `courseId` and `pageId` in the URL, not the form body
  ([#69](https://github.com/kSabchev/notecyclopedia/pull/69)). Reload open tabs; direct clients must
  [update](docs/development.md#file-upload-requests).

### Added

- *Automatic checks* on calculators check conversions written as numbers: `v_kmh * 3.6` for m/s is pointed out as
  converting the wrong way, and a conversion no number in the formula makes asks for a look. Correct ones, such as
  `v_kmh / 3.6` or `-mu / (2 * r) * 1000000`, pass, and later formulas are checked against their units. Closes SCI-03
  ([review](docs/audits/sci-03-unit-conversion-review.md)).

- *Continue reading* at the top of Home: the page you opened last, opening at the heading you were reading, with
  today's revision beside it. The other pages you opened stay under *Where was I*. On a phone the title is smaller so
  the card is on the first screen, and empty *AI sessions*, *Topics you asked about* and *Pinned formulas* are no
  longer shown.
- *No text found* on an upload that was read but has no text, such as scanned slides, instead of *Indexed*, with why
  search and the AI cannot use it. It offers no wiki article, which could not be drafted from it.
- *The lecture's tools* on lecture pages: the original, *Practise* for the lecture and its calculators stay at the top
  of the screen while you read, so comparing with the slides or trying a problem no longer means scrolling away from
  the passage. Headings reached through a link stop below them.
- *Continue at …*: a page remembers the heading you were reading under, once you stay there a few seconds. *Where was
  I* on Home opens the page at that heading. Opened any other way, without a link to another heading, the page offers
  one tap back to it. The place is your own and is forgotten when the heading is removed. No AI.
- Past exam problems can keep their text and answer. Mock exams ask those with text as they were, and backups and course
  packs carry them.
- *What is used* for admins: how often each screen and feature is used, by everyone together, with no users stored.
- *Something went wrong* now comes with a reference that finds the failure in the server's log, which is structured and
  holds no notes, answers or credentials.
- Mock exams: timed, from your saved questions and calculators, weighted by past exams; answers saved as you type,
  graded by AI in one request when you submit, with your own mark counting first, and a review by lecture.
- *What the plan covers* on a revision plan: the exam's lectures done, planned or missing, and suggested changes from
  late tasks, repeated mistakes, the latest mock exam and pages without a task, within the minutes a day. No AI.
- *Predict a change* on calculators and plots: predict, then compare the values, the formula and the plot. No AI.
- Calculator and plot blocks can open with an example's own values, and reset to them.
- *Suggested for today* on Home and Practise: lectures to work on, each with its reason (missed more than once,
  *Not yet*, due again, not tried, an exam ahead), without AI. Each rating is kept as an attempt per course. The
  Home count of questions to revisit is replaced by these suggestions (Home shows the first three).
- *Your progress in this course* on Practise: each lecture's counts and trend, questions missed more than once,
  and lectures not practised yet.
- Guided practice problems: hints for each step (what it needs, the formula, the step worked out), answers with
  units (`7550 m/s` for km/s), and why an answer is wrong when it follows from an earlier one or from rounding.
  Without AI.
- Practice problem results: each calculator practice problem counts once for your own course calculators, wrong at
  the first wrong step and right when every step is right without hints. Suggestions point to lectures whose problems you keep getting wrong, and progress shows how many
  you got right in the last two weeks. Personal backups include them; course packs do not.
- Personal backups now include your saved questions with their ratings and attempts; restoring relinks copies of
  course questions. Course packs still carry none.
- Course questions that editors share or write, practised by every member with personal ratings, and
  carried in course packs ([#63](https://github.com/kSabchev/notecyclopedia/pull/63)).
- *Builds on* prerequisites on a page and step-through calculator solutions
  ([#71](https://github.com/kSabchev/notecyclopedia/pull/71)).
- Common-mistake hints in calculator practice and page-based Check my working
  ([#72](https://github.com/kSabchev/notecyclopedia/pull/72)).
- Printable handouts and *Compare notation* in the course overview
  ([#73](https://github.com/kSabchev/notecyclopedia/pull/73)).
- Markdown download of a page and reference lists with BibTeX
  ([#74](https://github.com/kSabchev/notecyclopedia/pull/74)).
- A readable notes ZIP, offline reading of recent pages, one trusted-device copy and phone installation
  ([#75](https://github.com/kSabchev/notecyclopedia/pull/75)).
- Guided steps in lecture calculators, range and unit-scale warnings, and presentation mode
  ([#77](https://github.com/kSabchev/notecyclopedia/pull/77)).

### Changed

- Exam prep shows the past exams of all your courses, not only the one chosen for a new plan. *Add a past exam* asks for
  the course.
- First visits download less than a third as much: files are sent compressed, and formula rendering loads beside the page.
- Plots compute their formulas about 25 times faster.

### Fixed

- A page's paragraphs have space between them again, when reading and when editing. A new student's Home no longer has an
  empty gap under the course setup.
- The AI portal answers in the language of your question when the lecture it finds is in the other one.
- The AI portal and topic hubs find lectures in English for a question in Bulgarian, and the other way round.
- A past exam's title and count no longer run under its buttons on a phone.
- A formula gives the same value in the app, Python, HTML and Excel. Python and HTML exports also work with LaTeX in the
  theory, reserved words as keys and names starting with a digit.
- A calculator, plot or diagram copied and pasted in the editor keeps its contents.
- Hidden pages no longer reach AI prompts through stale indexes (F-01, [#66](https://github.com/kSabchev/notecyclopedia/pull/66)).
- Search no longer shows classmates' calculator names (F-02, [#67](https://github.com/kSabchev/notecyclopedia/pull/67)).
- Shared plans recheck course membership (F-03, [#68](https://github.com/kSabchev/notecyclopedia/pull/68)).
- Uploads are authorised before anything is written to disk (F-04, [#69](https://github.com/kSabchev/notecyclopedia/pull/69)).
- First-course setup, phone navigation and four other student issues (UX-01 to UX-06,
  [#70](https://github.com/kSabchev/notecyclopedia/pull/70)).
- Quiz visibility on phones, retrying a failed lecture and upload confirmation (UX-07 to UX-09,
  [#76](https://github.com/kSabchev/notecyclopedia/pull/76)).
- Out-of-range inputs are flagged, infinite inputs rejected and unit-scale mismatches in simple formulas
  warned about (SCI-01 to SCI-03, [#77](https://github.com/kSabchev/notecyclopedia/pull/77)).
- `pnpm lint` ignores a personal `.vscode/settings.json` (ENV-01, [#75](https://github.com/kSabchev/notecyclopedia/pull/75)).
- The offline page opens the live page by itself once the server answers. It could stay until *Try again* was
  pressed, when the connection came back slowly or only the server had been away (TEST-02).
