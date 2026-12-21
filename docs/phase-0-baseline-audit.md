# Phase 0: repository baseline audit

**Reviewed:** 21 December 2026  
**Repository:** [kSabchev/notecyclopedia](https://github.com/kSabchev/notecyclopedia)  
**Branch:** `main`  
**Inspected commit:** `bc144daf0065ebc942c7e221c4421b9c7680c0e3`  
**Scope:** static repository and GitHub Actions review. No application code was changed as part of this audit.

## Executive summary

Notecyclopedia already has a substantial foundation for the agreed product: a personal, self-paced study companion for scientific lectures. The repository contains course and lecture organization, a rich page/document model, formula and calculator tools, AI tutoring and reading help, lecture-aware quizzes, practice and revision plans, past exams, course sharing, course packs, and shared question sets.

**No major architectural rewrite is justified by this review.** The existing pnpm monorepo and shared domain package are appropriate for the current personal-use stage. The best next investment is improving the student learning loop and fixing the known engineering-health items already recorded in the roadmap.

The largest near-term engineering concern is not the choice of framework. It is controlling the resource and security boundary around uploaded files, archive imports, AI requests and eventual multi-user access.

This is a repository-level baseline, not a full penetration test, runtime test, or visual usability audit. Findings below distinguish verified implementation facts from risks that need further validation.

## 1. Repository and architecture inventory

### Repository snapshot

- Public GitHub repository; default branch is `main`.
- Inspected main commit: `bc144daf0065ebc942c7e221c4421b9c7680c0e3`.
- The inspected tree contains 456 tracked files.
- Latest merge at inspection was PR [#63](https://github.com/kSabchev/notecyclopedia/pull/63), adding shared question sets. Course packs were merged immediately before it in PR [#62](https://github.com/kSabchev/notecyclopedia/pull/62).
- No open pull requests were returned by the repository query at inspection.

### Technology and package layout

| Area | Current implementation |
|---|---|
| Workspace | pnpm 10 monorepo |
| Web | React 19, TypeScript, Vite, TanStack Router/Query, Tailwind 4, TipTap, KaTeX |
| Server | Node 22, Express 5, Drizzle ORM, PostgreSQL 16 + pgvector, Better Auth |
| Shared domain logic | `@nc/shared`: calculators, document model, orbit/transfer maths, study plans, file formats |
| AI | Anthropic Claude API, streamed responses, optional Voyage embeddings |
| Background work | pg-boss jobs |
| MCP | Separate stdio MCP server for Claude Desktop and Claude Code |
| Tests | Vitest, Node test runner, Playwright, integration tests against PostgreSQL |

The architecture is already divided along useful boundaries: web routes/screens, server routes, server services, database schema/migrations, shared domain logic and a separate MCP application. Keep these boundaries unless a concrete change proves they are insufficient.

## 2. Existing feature inventory

| Product area | Verified foundation | Remaining product opportunity |
|---|---|---|
| Courses and lectures | Courses, roles, lecture originals, course overview, linked pages | Make the first-time and day-to-day study path more obvious |
| Notes and knowledge | TipTap pages, math, formulas, terms, references, backlinks, topic hubs, revision history | Surface prerequisites and relationships in the reading flow |
| Calculators | Personal calculator library, units, checks, step-by-step calculation support, plots and exports | Guided worked examples with one step revealed at a time |
| AI learning | Tutor, reading selection help, quick checks, article drafting, calculator generation/review | More reliable lecture-grounded explanations and mistake-specific feedback |
| Exam preparation | Saved lecture questions, question bank, practice rounds, ratings/rests, plans, past exams | A deliberate exam/test composition workflow and timed exam sessions |
| Lecturer support | Course roles, shared question sets, course packs, overview and lecture material | Curate, review, assemble and export complete tests/exams |
| External AI workflow | MCP read and controlled save tools, scoped personal tokens | Keep token permissions and course isolation under review as tools expand |
| Data portability | User backup/restore and course-pack import/export | Test disaster recovery separately from user-level backup |

Important correction to avoid duplicated work: spaced revision, question banks, course sharing, course packs and shared course questions already exist in some form. Improve those systems rather than creating parallel subsystems.

## 3. Product and UX findings

### Product direction is already close

The README describes a personal study workbook and tutor. The roadmap says the student's daily path should come first and hosting should come later. This matches the newly agreed direction.

There was, however, a priority mismatch: the roadmap's short **Next up** list put lecturer handouts and notation checks ahead of the student learning tasks, despite its student-first principle. This audit branch updates that ordering.

### Main UX risk: feature distribution

The user guide shows a broad product surface across Courses, Lectures, Wiki/pages, Calculators, AI Portal, Practice, Exam Prep, Past Exams, Files and Settings. The capabilities are substantial, but the student may have to understand the app's internal feature categories before they can follow a natural learning process.

The next UX review should test these journeys end to end:

1. Create a course and upload the first lecture.
2. Turn the lecture into a useful, readable study page.
3. Understand a difficult concept and find its prerequisites.
4. inspect a formula, understand its variables and use a calculator.
5. Work through an example, then solve a similar problem independently.
6. Practise questions and identify what needs revision.
7. Return later and continue from the right place.

The lecturer journey should be tested separately:

1. Select course material.
2. Generate questions grounded in that material.
3. Review, correct and curate the questions.
4. Assemble a test or exam at a chosen difficulty.
5. Export a clean student-facing version and an answer key.

The current feature set supports parts of these journeys, but the repository review does not establish that the complete flows are discoverable or friction-free.

### UX work to prioritise

- Improve the course overview as the entry point into a subject.
- Make the relationship between lecture original, study page, formulas, calculators and practice explicit.
- Make reading and editing modes clearly distinct.
- Connect explanations and formulas to prerequisites and worked examples.
- Keep AI actions contextual and on request; do not introduce background generation.
- Validate the journeys at phone width as well as desktop.

A visual review of the running application is still required. The repository review did not render or inspect every screen in a browser.

## 4. Engineering health

The project already has stronger-than-minimal engineering practices:

- CI runs lint, documentation-link checks, type checking, database migrations, coverage-gated tests, Playwright browser tests and production builds.
- Server integration tests use a dedicated PostgreSQL test database.
- AI prompt evaluations can exercise the real API on request.
- Shared domain logic has unit tests.
- Route-level integration tests cover major server areas.
- Phone-width browser checks are part of the test suite.

The current workflow for the inspected main commit was still running when checked. Lint, documentation links, typecheck and test-database migration had passed; unit/integration tests were still running, with browser tests and build pending. Do not mark the inspected main commit green until the workflow completes.

### Known engineering items already in the roadmap

These remain valid and should be tackled in small, focused changes:

1. Centralised TanStack Query key factories.
2. A shared runtime-validated API contract between web and server; the web API client is manually typed.
3. Consistent widget attribute/data schemas so the editor cannot silently drop widget-specific fields.
4. Database-backed prompt evaluations for chat, topic hubs and daily questions.
5. Structured server logs, request IDs and error tracking.
6. Reliable screen-ready markers for browser tests.
7. A documented, repeatable way to run shared-package tests on Windows where native Vitest/Rollup binaries may be blocked.
8. Formula compilation/equivalence tests across calculator, Python, HTML and Excel outputs.
9. Import-boundary linting inside `@nc/shared`.

Do not split `@nc/shared` into more packages yet. The roadmap itself correctly defers that until a second subject or an external consumer creates a real need.

## 5. Security and reliability review

### Controls observed in the code

- Course membership and role checks are centralised in `apps/server/src/access.ts`.
- File listing, download and mutation paths check course access.
- Calculator records are personal and loaded by both calculator ID and owner ID.
- Personal access tokens store a SHA-256 hash, support revocation and distinguish read from write scope.
- Token-authenticated requests are restricted to an allowlist of routes and write operations.
- Uploaded file MIME types are selected from an extension allowlist rather than trusted from the browser; only selected safe types are served inline.
- Backup ZIP imports reject unexpected paths, duplicate entries, encrypted entries and excessive entry counts/sizes, and validate the manifest before restoring data.
- Prompt tests enforce the rule that uploaded notes and documents are data, not instructions.

These are positive controls, not proof that every endpoint and edge case is secure.

### Risks to validate before small-group hosting

| Priority | Area | Observation and next check |
|---|---|---|
| High before external hosting | Upload resource exhaustion | File uploads allow up to 20 files of 100 MB each per request. Confirm quotas, concurrency limits, cleanup on every failure path and parser memory/time limits. |
| High before external hosting | Request throttling | The inspected app setup does not show general rate limiting. Add limits for authentication-sensitive operations, uploads, AI generation and MCP token traffic before exposing a shared instance. |
| High before external hosting | File parsing isolation | The roadmap already identifies moving PDF/Office/archive parsing into a bounded worker. Enforce memory, CPU/time and archive expansion limits. |
| Medium | File content validation | Upload acceptance is extension-based. Test malformed and polyglot files against the extractors; consider content/signature checks where practical. |
| Medium | Security headers | The Express app disables `x-powered-by`, and downloads set `nosniff`; a full CSP and production security-header policy are still roadmap work. |
| Medium | AI retrieval isolation | Retest every AI and search path with multiple users, roles, moved pages, hidden-from-AI pages and shared course questions. Include prompt-injection fixtures in uploaded material. |
| Medium | Token lifecycle | Existing scope/revocation controls are good. Add tests for expiry policy if introduced, concurrent revocation, least privilege and sensitive data exposure through newly added routes. |
| Medium | Backup/restore | Existing validation is substantial. Continue testing malformed archives, large compressed payloads, interrupted restore, duplicate IDs and restore rollback. User backup is not a substitute for server disaster recovery. |

No confirmed authorization bypass or exploitable vulnerability was established by this static review. The table is a risk-based validation list, not a vulnerability report.

## 6. Recommended Phase 0 follow-through

| Order | Work | Output |
|---|---|---|
| 1 | Finish current main CI run and record the result | Known-good baseline or a concrete failure list |
| 2 | Run the application locally and inspect all primary student journeys | UX findings with reproducible steps and screenshots |
| 3 | Review every route's authorization and data ownership, including AI/MCP | Permission matrix and targeted tests |
| 4 | Exercise upload, archive import and restore edge cases | Resource/security test list and fixes ranked by risk |
| 5 | Map existing features to student and lecturer workflows | Feature inventory with done/partial/missing status |
| 6 | Break the next roadmap items into small implementation tasks | Backlog with dependencies and acceptance criteria |

## 7. Recommended implementation order after Phase 0

1. **Student path:** prerequisites on a page; guided worked examples; common-mistake feedback.
2. **Learning coherence:** improve connections between lecture pages, formulas, calculators, examples and practice.
3. **Lecturer workflow:** printable handouts and notation consistency checks, followed by a reviewed test/exam composition workflow.
4. **Engineering health:** query-key factories, API contracts and widget schema consistency in focused PRs.
5. **Small-group readiness:** upload/AI limits, parser isolation, CSP/security headers, monitoring, production deployment and disaster recovery.

This is deliberately incremental. A major architectural change should be proposed separately with evidence, alternatives, migration cost and rollback strategy before implementation.

## 8. Limits of this audit

This review used GitHub repository metadata, source files, documentation, recent commits and Actions status. It did **not**:

- install dependencies or run the application locally;
- run tests locally or wait for the in-progress main workflow to finish;
- inspect every server route line by line;
- perform penetration testing or fuzzing;
- inspect production infrastructure, secrets, database contents or deployed logs;
- visually inspect every screen in a live browser;
- validate the correctness of every scientific formula or generated AI answer.

Those are follow-up activities, not assumptions. The audit should be updated as those checks are completed.


## Follow-up reviews

The route-by-route authorization and data-isolation follow-up is documented in the [Phase 0 authorization review](phase-0-authorization-review.md). It records the current API access model, confirmed source-level findings, test gaps and recommended fix order. This follow-up was reviewed against the merged baseline commit and does not change application behavior.
