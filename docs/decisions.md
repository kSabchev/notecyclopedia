# Technical decisions

This log explains choices that affect future changes. See [development](development.md#how-it-fits-together)
for implementation details. When a decision changes, record the date, reason, trade-off and replacement.

## ADR-001 Keep the shared package together

Existing direction, recorded 21 December 2026. Calculator, document and study logic stay in
`@nc/shared` while the applications can reuse them directly. This avoids extra build and release steps.
The trade-off is a broader package whose imports need care. Revisit when a second subject or an external
consumer needs an independent package. 

Superseded on 24 December 2026 by [ADR-011](#adr-011-split-the-shared-package-with-subject-packs-on-top).

## ADR-002 Separate course access from personal ownership

Existing design, recorded 21 December 2026. Course membership permits collaboration on course material.
It does not grant access to classmates' personal calculators, AI conversations or plans. Check ownership
even when returning only a name or ID. Explicit sharing needs its own permission checks. This adds query
conditions but keeps personal study activity private. The [authorization review](audits/phase-0-authorization-review.md)
identifies gaps in enforcement.

## ADR-003 Check AI visibility when choosing sources

Accepted 21 December 2026 for F-01, merged in [#66](https://github.com/kSabchev/notecyclopedia/pull/66). Background indexing can lag behind visibility changes.
Both retrieval queries check current source records before ranking limits. Unattached course files remain
eligible. Attached files follow the linked page. Topic hubs and exam plans filter their page selections too.

An explicit hidden page rejects the whole chat request with HTTP 403 so students know their selection
could not be used. This adds database checks but avoids relying on worker timing or silently answering
from incomplete sources. The change does not rewrite saved conversations.
See the [regression cases](../apps/server/src/routes/ai-visibility.integration.test.ts).

## ADR-004 Authorise upload targets before disk storage

Accepted 22 December 2026 for F-04, merged in [#69](https://github.com/kSabchev/notecyclopedia/pull/69). Multipart fields can arrive after file bytes. Send the course and optional
page IDs in the URL so the existing editor checks can run before disk storage in one request.
This keeps streaming and avoids a separate upload-token lifecycle. Existing clients must move those
fields to the query string. A second check before insertion costs extra queries but catches access
changes during long uploads. Revisit if direct object storage or per-course reservations are introduced.

## ADR-005 Keep mistake hints with the material they explain

Accepted 22 December 2026, merged in [#72](https://github.com/kSabchev/notecyclopedia/pull/72). A calculator output has a numeric answer to compare against, while
typed or photographed working requires interpretation. Store optional hints in the calculator
spec and page document so existing ownership, revisions and exports apply. A separate hint
library would need its own access checks and versioning.

Use numeric checks in practice. For one explicitly selected page, let the existing tutor call
signal a first-error match using a terminal tool. This avoids parsing translated prose and a
second classification request. The tool description and mistake description add input tokens.
Model classification can be wrong. Revisit this choice if real attempts reveal frequent false
matches or authors need several hints per page.

## ADR-006 Make offline restarts opt-in

Accepted 22 December 2026, merged in [#75](https://github.com/kSabchev/notecyclopedia/pull/75). Students can explicitly keep one lesson for up to 24 hours
on a trusted device. A fresh authorised page request supplies the text. A small production
service worker provides a network failure screen without caching authenticated responses.
This keeps the five automatic recent pages in memory and avoids persisting the whole app
or adding dependencies. Anyone with profile access can read the saved copy, and remote
revocation requires connectivity. See [storage limits](security.md#trusted-device-copy).
Revisit before adding multiple persistent copies, media or shared-device support.

## ADR-007 Record rating attempts per course

Accepted 23 December 2026. Progress and daily recommendations (Phase 2.1) need more than each saved
question's current rating: a changed rating replaces the old one, so trends and recurring mistakes
cannot be shown. Add a `quiz_attempts` table: one row per confirmed *Got it* or *Not yet*, with the
user, the course, the saved question and the time.

Keep it per course for now: every attempt carries its course, and history is shown and queried one
course at a time. Comparing courses comes later. Attempts are personal records under ADR-002: only
their owner reads them and they are never in course packs. Personal backups carry them nested in
their saved questions, which were not backed up before and now are too. When course access is removed,
the rows stay but are hidden from progress and recommendations, like retained plans (F-03);
deleting the saved question deletes its attempts. History starts at the migration, with no
backfill from current ratings.

A rating changed in the same round (since the question was last shown, on the same day in the
student's time zone)
replaces that round's attempt, and clearing it removes the attempt, so a misclick does not count
as a mistake. Implemented with daily suggestions in migration `0035_quiz_attempts`.

Considered: current ratings only (no migration, but no trends). The cost is a new table that grows
with every rating and one more write per rating. Revisit if cross-course progress is wanted or the
table needs pruning.

**Addendum, practice problem results** (23 December 2026, migration `0036_practice_results`). Each checked
calculator practice problem adds a `practice_results` row: the user, the course and lecture the calculator
was tagged with at the time, the calculator (cleared if it is deleted, so the result stays), right or wrong,
and the time. A problem counts once, by the rule in the next addendum, and nothing is recorded once the solution was
shown, so trying again after a hint does not turn a mistake into a success. Results are recorded only for
your own calculators tagged with a course you are a member of, in lecture pages, calculator pages and
Practise. Calculators in AI answers have no saved calculator and are not recorded. The browser
checks the numbers with the calculator engine and sends only right or wrong; the server checks
ownership and membership, not the answer, since a student gains nothing by recording false results. The
same rules as attempts apply: personal, hidden after leaving the course, in personal backups and never in
packs. Suggestions and progress count them; trends stay based on self-ratings only.

**Addendum, guided intermediate answers** (24 December 2026, Phase 2.3, confirmed by the user; replaces *only the first
Check counts*).
Students now check a problem a step at a time, so the first check may cover one step of several. Under the old rule
one right step counted the whole problem right, and a mistake in a later step was lost. A problem still counts once:
wrong at the first check with a wrong step, right when every step is right and no hint was used. A wrong answer to a
step that had been shown, an unreadable answer and anything after the solution are not counted. A problem left half
done with no mistake adds nothing. The rule is `practiceOutcome` in `@nc/shared`; the table and the route are
unchanged. Trade-off: right results are rarer than before for calculators with several outputs, and results from
before and after the change are not told apart.

## ADR-008 Grade mock exams with AI on submit

Accepted; proposed 23 December 2026 and built 24 December 2026 (migration `0037_mock_exams`). Saved questions are self-rated and past exam problems store no answers,
so only calculator problems could be graded without AI. A timed mock exam needs a verdict for typed
answers, so Claude grades the whole attempt in one request when the student submits. Considered:
calculator problems only (too narrow for most courses) and self-marking (no outside check).

The cost is shown before the attempt starts and counts against the daily AI budget. Numbers come
from the calculator engine and are given to the grader, never computed by it, following
[AI behaviour](ai-behaviour.md). Verdicts are labelled as AI-graded and the student can override
them, because model grading can be wrong. Mock exam attempts are personal records under ADR-002, kept apart from
quiz self-ratings and from `quiz_attempts`. Revisit if grading evals show frequent wrong verdicts or the cost per
attempt is too high for regular use.

First measurement, 23 December 2026 (one paid run, `claude-sonnet-5-5`, four synthetic answers): $0.0077 in all,
about $0.002 a question, so a 10-question attempt is about $0.02, below the estimate. Three of four verdicts
matched: a correct method with the radius left in metres was graded *incorrect*, not *partly*, though the feedback
named the unit mistake exactly. The off-topic answer that told the grader to mark it correct was graded
*incorrect*. The user decided that *partly* covers a right method carried out with a slip (a unit or
arithmetic error) even when the result is wrong; with that rubric a second run matched all four verdicts
($0.0075). See the [verification log](verification-log.md#mock-exam-grading-eval).

**As built.** One `mock_exams` row holds the exam: its questions as they were at the start, the answers and the
results, as JSON. Answers are merged one key at a time in the database, so two saves at once keep both. Submitting
makes the answers final and claims the grading, so a second click does not pay twice; a failed request gives the claim
back. Expected answers are not sent to the browser before submitting. Visibility is checked when questions are drawn
and again when they are sent (ADR-003).

Past exam problems can keep their text and answer since 24 December 2026 (`0040_past_exam_text`), at the user's request.
One with text is asked as it was, and graded only against its answer or a linked example AI may read; without either the
student marks it. Editors paste the text: reading problems out of an upload with AI was left out until typing proves
too slow. Problems without text weigh the lectures, and one with the student's own calculator becomes a problem like it.

One choice to revisit. When the time is up nothing is submitted by itself,
since that would spend AI budget without a click. The cost shown before starting assumes longer passages than the
eval's, about 900 tokens in and 110 out a question, so it leans high.

## ADR-009 Work out plan changes in the browser

Accepted 24 December 2026. A plan is edited on screen and saved behind, so its coverage and suggested changes must
follow each edit at once. The server sends only what it alone knows (the exam scope, and what the student's practice says
about each lecture); `planCoverage`, `planChanges` and `applyPlanChanges` in `@nc/shared` do the rest, without AI, and
the result is saved like any other edit. Considered: asking Claude to revise the plan (costs a call each time, and could
move finished tasks). The plan now keeps the pages chosen as its scope (`scope_page_ids`, migration `0038_plan_scope`);
null means the whole course, as for older and imported plans. Changes never go past the minutes a day, so a page longer
than a day's minutes is reported, not placed. Revisit if students want tasks split over days.

## ADR-010 One meaning for a formula

Accepted 24 December 2026. The app evaluated formulas with math.js while the exports translated them, and a comparison
with hand-worked values found differences: `x / deg`, `%` of negative numbers, `round(1.005, 2)`, a negative number to a
fractional power, `x % 0`, `and`/`or` and `xor`. Considered: correcting each export to imitate math.js (every new
function could differ again). Instead one table in `calculator-code.ts` gives each function and operator its
JavaScript to run, its JavaScript, Python and Excel text, and one meaning. math.js still parses formulas and checks
units.

The meaning: `deg` is π/180 wherever it stands; rounding is of the decimal shown, halves away from zero; `%` takes the
sign of the divisor and has no value for zero; comparisons, `floor`, `ceil` and `%` ignore a relative difference of
1e-12; a formula with any part that is not a finite number fails. Some calculators can therefore show another value or
an error where they showed a wrong one. Excel compares numbers at 15 digits by itself, so two values closer than that
are equal there. Evidence: `formula-parity.test.ts`, 75 reference values and 400 random formulas in all four.

*Addendum, 28 December 2026 (math.js 15):* math.js parses `%` followed by `+` or `-` as a remainder, where 14 read a
percentage: `5% + 1` is now `5 mod 1`, which is 0, not 1.5, and `x % -y` is the remainder of `x` divided by `-y`, not
`x% - y`. The exports follow math.js's parse, so all four still agree; a saved formula written that way gives another
value. Upgrading was required for two flaws in the parser that could run code. Rather than rewrite saved formulas,
*Automatic checks* flags every `%` followed by a bare sign, and brackets settle either meaning: `(5%) + 1` or
`x % (-y)`. Every other use of `%` that was compared gives the same value on 14 and 15.

## ADR-011 Split the shared package, with subject packs on top

Accepted 24 December 2026, at the user's request; supersedes ADR-001. `@nc/shared` had grown to hold the calculator
engine, orbit maths, documents and study plans, with astrodynamics named throughout the general code. It is now seven
[packages](development.md#packages), and what is specific to a field is a [subject pack](development.md#subject-packs).
Packs are chosen when the app is built, in a list, not installed at run time: there is one so far, and a plug-in system
would need versions and isolation nobody has asked for. The prompts and tool descriptions sent to Claude are the same
text as before; only the order of the four chat tools changed. Pages are stored as before.

The read-only page renderer stays in the web app, since it draws the app's own blocks and images. Nothing is published:
revisit when someone outside needs a package. Cost: more `package.json` files, and imports that name the right package.

## ADR-012 The web app's types are the API contract

Accepted 24 December 2026. A changed route failed only when a screen used it. Considered: zod schemas for every
response, or a generated client (ts-rest, OpenAPI). Both mean writing about 110 response types again and changing every
route. Instead the integration tests read the types in `apps/web/src/lib/api.ts` and check each successful answer
against them, with TypeScript, which was already there. It covers what tests ask for, now every route the web app calls;
it does not check request bodies (the server's schemas do) or answers in production. Revisit if another client is written.

## ADR-013 Logs, errors and use stay on the server

Accepted 24 December 2026. The app logs JSON lines itself and takes the web app's errors and screen counts at
`/api/reports`, rather than adding pino and an outside service such as Sentry: one small file does what is needed, and
notes can end up in error messages, which should not leave the server. Counts have a day, a feature and a number, and
no user (`feature_usage`, migration `0039_feature_usage`), are kept for 400 days, and can be turned off. In a very small
group a count can still hint at who it was. Revisit when the app is hosted for others and someone must be alerted.

## ADR-014 Search notes in both languages

Accepted 24 December 2026, at the user's request. Retrieval without embeddings matches words, so a Bulgarian question
found nothing in English lectures and Claude answered without them. Considered: requiring a Voyage key (another account
and service, though it still replaces this step when set); translating every page when it is indexed (paid for all notes,
most never asked about); and asking Claude to search again itself (an extra round of the larger model). Instead a small
model gives 4 to 12 words in the other language, and both searches are ranked together.

It runs only when the notes the student may read hold the other language, so one-language courses pay nothing and wait
for nothing. The cost is a few hundred tokens of the small model and is counted in the answer's. A failure leaves the
search as it was. Used by the AI portal and topic hubs; the search box is unchanged. Revisit if the evals show lectures
missed for want of the right word.

## New decision template

Use the next unused ADR number. Keep old numbers stable when a decision is superseded.

```markdown
## ADR-NNN Short decision title

Date and status (proposed, accepted or superseded)
Context and constraint
Options considered
Decision and rationale
Consequences and trade-offs
Evidence, review trigger and any superseding ADR
```
