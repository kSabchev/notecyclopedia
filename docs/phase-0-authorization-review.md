# Phase 0: authorization and data-isolation review

**Reviewed:** 21 December 2026  
**Repository:** [kSabchev/notecyclopedia](https://github.com/kSabchev/notecyclopedia)  
**Branch:** `main`  
**Inspected commit:** `f625e7e2b3c05f1c01d12f13db5838048680d7e9`  
**Scope:** static review of API mounting, authentication, course access helpers, server routes, relevant services and existing integration tests.

This is a focused source review. No application code was changed, and no local runtime, database integration test, penetration test or deployed environment was exercised. Findings are based on the code paths described below and should be confirmed with regression tests before release.

## Executive summary

The API has a sound central foundation: all `/api` routes other than the explicit health/auth endpoints are mounted behind `requireUser`; course membership and role checks are centralised; personal calculators, AI threads, tokens and links generally use owner-scoped queries; and personal access tokens have a narrow route/method allowlist.

The review found three concrete authorization/data-isolation defects and one resource-control weakness:

1. **High:** course-wide AI paths do not consistently enforce the page setting `aiVisible`. In particular, AI chat retrieval and topic-hub generation can use content from pages marked as unavailable to AI. Attached-file chunks are also not filtered by the page setting in retrieval.
2. **Medium:** global search can disclose the names and IDs of calculators owned by other members of the same course.
3. **Medium:** a former course member can share a retained personal study plan with a current member because plan sharing validates the recipient's membership but not the sender's.
4. **Hardening:** the file upload middleware writes files to disk before the route checks whether the authenticated user has editor access to the target course.

These are targeted issues. The review did not establish a general bypass of the central course access helper.

## 1. Authentication and authorization structure

### API entry points

- `/api/auth/*` is handled by Better Auth.
- `/api/health` is intentionally public.
- The remaining `/api` router is mounted after `api.use(requireUser)`.
- `requireUser` accepts a Better Auth session or a personal access token.
- Token requests are restricted by `TOKEN_ROUTES`; write tokens are further restricted by `TOKEN_WRITES`. Tokens cannot reach AI chat, files, backup, tokens or admin routes.

### Central access helpers

- `courseRole(courseId, userId)` returns the user's current course role.
- `assertCourse` enforces viewer/editor/owner minimum roles and hides non-members behind a 404.
- `loadPage` loads a page and then checks current course membership.
- File routes use a corresponding `loadFile` helper that checks the file's course role.

### Route-level ownership patterns observed

| Area | Observed boundary |
|---|---|
| Courses and membership | Course reads require membership; course changes and member management require owner; course constants require editor for writes. |
| Pages and revisions | Reads require viewer; edits, moves, append, restore and delete require editor. |
| Files | Reads/downloads require viewer; upload, relink, reindex and delete require editor. |
| Calculators | Read/change/archive/delete queries are scoped to `ownerId`; course tags require membership. |
| AI threads/messages | Thread and message reads/mutations are scoped to the owning user. |
| Course questions | Shared-question writes and edits check editor role; personal question-bank mutations are scoped to the user. |
| Past exams | Reads require viewer; create/update/delete require editor; linked pages/files are checked against the course. |
| Study plans | Plan records are scoped to their owner; course membership is checked on plan creation/import, but is not consistently rechecked for all course-dependent operations. |
| Tokens and useful links | Queries and mutations are scoped to the signed-in user. |
| Admin usage | Sensitive usage data checks the configured admin email allowlist. |
| Backup | Personal backup is user-scoped; course-pack export requires editor access. |

## 2. Findings

### F-01 — High: AI visibility is not consistently enforced

**Affected paths**
- `apps/server/src/services/retrieval.ts`
- `apps/server/src/routes/ai.ts` (`POST /ai/chat`)
- `apps/server/src/services/topic-hub.ts`
- `apps/server/src/services/study/exam-plan.ts`

**Evidence**
- The UI label for the page setting is: **“AI may use this page and its files as sources.”**
- Lecture quiz generation, daily-question topic selection and course overview summaries explicitly filter to `pages.aiVisible = true`.
- The hybrid `retrieve()` query searches `chunks` by `course_id`, but does not join the source page/file to check `aiVisible`.
- The chat route's explicit `pageIds` path calls `loadPage`, which checks course membership but does not check `page.aiVisible`.
- Topic-hub target selection queries terms/pages by course and topic without filtering `aiVisible`; it also calls the same unfiltered `retrieve()`.
- Exam-plan `planPages()` selects course pages and their section headings without filtering `aiVisible`, then supplies those details to the AI plan generator.
- Page reindexing is queued when a page is saved. The worker removes hidden page chunks when it processes the job, but retrieval itself does not enforce the setting at query time. File chunks are indexed separately, and page reindexing does not itself remove the linked file's chunks.
- The search route already has a visibility condition for linked files: unlinked files are eligible, while files attached to a hidden page are excluded. The retrieval path does not apply the equivalent condition.

**Impact**

Content from a page marked as unavailable to AI can be included in an AI chat or topic-hub request. A linked file's chunks can remain in the retrieval index and can also be returned because retrieval does not check the file's page relationship. The asynchronous page reindex job is not a sufficient access boundary.

**Recommended correction**
1. Enforce visibility in the retrieval SQL itself, not only by relying on background reindexing.
2. For page chunks, require the source page to be AI-visible.
3. For file chunks, mirror the search rule: allow unlinked files, but exclude files linked to a page that is not AI-visible.
4. Apply the same visibility rule in topic-hub target selection and exam-plan page selection.
5. Decide explicitly whether a user-selected `pageIds` source may override the page setting. The safer default is to reject hidden pages unless the user deliberately changes the setting or confirms a one-off override.
6. Add regression tests for default chat retrieval, explicit page selection, topic hubs, exam plans and files attached to hidden pages. Include the case where a hidden page still has stale chunks while background jobs are pending.

**Existing coverage gap**

The AI integration tests verify that lecture quizzes omit a hidden page. The token integration tests verify hidden-page filtering for token page reads, search, formulas and overview. They do not cover the separate in-app chat retrieval path, topic hubs or exam-plan generation with hidden pages.

### F-02 — Medium: global search exposes other members' calculator metadata

**Affected path:** `apps/server/src/routes/search.ts`

The calculator search branch includes rows where `course_id` belongs to any of the user's courses, without also requiring `owner_id = user.id`. This conflicts with the calculator route's explicit rule that calculators are personal and with `loadCalc()`, which scopes calculator access by both ID and owner.

A member can therefore receive another member's calculator name and ID in `GET /api/search`, even though opening the calculator itself is denied.

**Recommended correction**
- Scope the search query to `owner_id = user.id` as well as the existing course/personal conditions.
- Add an integration test with two members, each owning a calculator tagged to the same course. Each member's search results should include only their own calculator.

**Existing coverage gap**

There is no dedicated server search-route integration test in the inspected tree.

### F-03 — Medium: former course members can share retained study plans

**Affected path:** `apps/server/src/services/study/plan-sharing.ts`

`sharePlan()` loads a plan by `id` and `userId`, so it proves the sender owns the plan. It then checks that the recipient is a member of the plan's course. It does not check that the sender is still a member.

Removing a member deletes their `course_members` row but does not delete their personal `exam_plans` row. A former member can therefore share a retained plan with someone who remains in the course. The plan is private by default, but this operation transfers a copy into the active course member's inbox.

**Recommended correction**
- Require the sender to still have a course role before creating a share.
- Add an integration test: create a plan as a member, remove that member from the course, attempt to share it with a remaining member, and expect denial.
- Also recheck membership in `GET /study/plans/:id/minutes`: it loads an owner-scoped plan and then returns page IDs with content-derived revision-time estimates for the plan's course without verifying current membership.

The owner-scoped plan read/edit/delete behavior can remain personal if that is the intended product rule. Course-dependent operations must revalidate current membership.

**Existing coverage gap**

The study integration test covers sharing with current members and rejecting non-member recipients. It does not test a sender who has been removed from the course.

### F-04 — Hardening: upload files are written before editor authorization

**Affected path:** `apps/server/src/routes/files.ts`

The route is registered as `files.post('/', upload.array('files'), handler)`. Multer's disk-storage middleware runs before the handler parses the course ID and calls `assertCourse(courseId, user.id, 'editor')`.

The global `requireUser` middleware prevents unauthenticated uploads, and the handler removes uploaded files when authorization or later validation fails. However, an authenticated viewer or a member of another course can still make the server receive and write up to the configured per-request limit (20 files × 100 MB) before the request is rejected and cleanup runs.

**Recommended correction**
- Validate the target course and editor role before accepting file bytes. Because multipart field ordering is client-controlled, use a deliberate preflight or a two-step upload flow rather than trusting that `courseId` arrives before the file parts.
- Add request-level upload throttling and per-user/course quotas before small-group hosting.
- Test that an unauthorized upload is rejected before any file is persisted to the upload directory.

This is a resource-exhaustion weakness, not an authorization bypass to stored course files.

## 3. Other checks and positive controls

- The central `requireUser` middleware is mounted before all ordinary API routers.
- The token allowlist prevents personal access tokens from reaching sensitive routes, and write tokens have a small explicit mutation allowlist.
- Page/file reads use course membership checks; page/file mutations use editor checks.
- Calculator data access is consistently owner-scoped in the calculator, formula-related calculator and study-plan calculator-link paths. The exception found is the global search query in F-02.
- AI thread reads and message quick-check operations are scoped through the owning thread/user.
- Course-question helpers check editor access on the page's current course.
- Past-exam routes check current course membership and role; linked uploads/pages are constrained to the same course.
- Admin Claude usage data checks the configured admin email allowlist.
- Personal links and access tokens are scoped to the current user.

No broader cross-course page/file authorization bypass was established in this static pass.

## 4. Recommended fix order

1. **F-01 AI visibility:** enforce visibility at every AI source query and add regression tests. This is the highest priority because it affects content intentionally excluded from AI.
2. **F-02 Calculator search:** add owner scoping and a two-user search test.
3. **F-03 Study-plan sharing:** require current sender membership and cover member removal in tests.
4. **F-04 Upload pipeline:** authorize before disk writes, then add quotas/rate limits and test cleanup behavior.

Keep each fix focused. No architectural rewrite is needed to address these findings.

## 5. Review limitations

This review inspected source and existing tests on the stated `main` commit. It did not:
- run the application or integration tests locally;
- exercise the findings against a live database;
- run fuzzing or penetration testing;
- inspect production storage, logs, reverse-proxy limits or deployment configuration;
- verify all concurrent membership-change races.

Treat the findings as source-backed defects/weaknesses requiring targeted regression tests, not as the result of a completed penetration test.
