# Development

How the code is organised, how to test and measure it, and what to do when something goes wrong. Running the app is in
the [README](../README.md); settings are in [configuration](configuration.md).

## Stack

| Part | Tech |
|---|---|
| Monorepo | pnpm workspaces: `apps/web`, `apps/server`, `apps/mcp` and the [packages](#packages) |
| Web | React 19, TypeScript, Vite, TanStack Router and Query, Tailwind CSS 4, TipTap, KaTeX, i18next (English, Bulgarian) |
| Server | Node 22, Express 5, Drizzle ORM, PostgreSQL 16 with pgvector, Better Auth (email and password), pg-boss jobs, multer |
| Files | unpdf (PDF), officeparser (DOCX, PPTX, XLSX, ODF), Claude for images |
| AI | Claude API (`@anthropic-ai/sdk`), streamed over server-sent events; Voyage embeddings (optional) |
| Calculators | JSON validated with zod, evaluated by math.js built from only the parts calculators use (`calculator-math.ts`) |
| MCP | `@modelcontextprotocol/sdk` over stdio, reading the API with a personal access token |
| Checks | Biome (lint and format), TypeScript, Vitest, `node --test`, Playwright, GitHub Actions |

The design reference is in [`design/`](../design/README.md).

## Layout

```
packages/             Logic used by the apps, with unit tests; see Packages below
apps/server/src
  routes/             HTTP routes, one file per area; integration tests (*.integration.test.ts) cover them by area
  services/           What the routes do: backup/, study/, chat and chat tools, calculator generation and review,
                      daily questions, topic hubs, page review, article drafts, retrieval and indexing, jobs
  services/prompts.ts Every prompt sent to Claude
  db/                 Drizzle schema; migrations are in apps/server/drizzle
  testing/            Helpers for integration tests
apps/web/src
  routes/             One screen per route, loaded on demand
  components/         Shared parts; larger screens have folders: ai/, calculator/, files/, page/, widgets/.
                      Heavy parts load when first used: the editor, the Markdown renderer (`Markdown.tsx` wraps
                      `MarkdownRenderer.tsx`), the help panel
  lib/                The API client, formatting, lectures and links helpers
  locales/en, bg      UI text, one file per area; Bulgarian is typed against English
  packs/              What each subject pack looks like: its blocks, its form in the insert dialog, its links
apps/web/tests/e2e    Browser tests
apps/mcp/src          The MCP server for Claude Desktop and Claude Code: tools.ts (the server and its instructions),
                      tools/ (read.ts, compute.ts, astrodynamics.ts, save.ts), format.ts (text for Claude, spec checks),
                      api.ts (the API with a token), index.ts (stdio)
skills/               Claude skills (SKILL.md each) for the calculator JSON, the math style and plan files;
                      apps/mcp/src/skills.test.ts checks their examples with the app's own checks
```

## Packages

None is published. Each may import only the ones listed, which `scripts/check-boundaries.mjs` (part of `pnpm lint`) and
the package's own dependencies enforce. All have `"sideEffects": false`, so a page downloads only what it uses
([ADR-011](decisions.md#adr-011-split-the-shared-package-with-subject-packs-on-top)).

| Package | Holds | May import |
|---|---|---|
| `@nc/format` | Numbers, zod errors and file names as text | |
| `@nc/calc` | Calculator specs, the formula engine, unit checks, solutions, practice, exports | format |
| `@nc/orbit` | Orbit maths, transfers, TLEs, mission files | |
| `@nc/orbit-view` | The React orbit and transfer diagrams, their text in English and Bulgarian, the coastline | format, orbit |
| `@nc/doc` | The page document: ids, terms, references, text, math in text, Markdown, bibliography | format |
| `@nc/study` | Study days, plans and their files, plan changes, dates, past exams | |
| `@nc/shared` | What ties them into this app: API types, page blocks, built-in constants, subject packs | all but orbit-view |

`docText` in `@nc/doc` knows no blocks; the apps use `docToText` from `@nc/shared`, which describes them.

### Subject packs

Everything about one field is a pack: `packages/shared/src/packs/<field>/`, with astrodynamics the first. To add one:

1. `index.ts`: a `SubjectPack` with its constants, the quantities that are constants (so calculators do not ask for
   them), useful links, how its blocks read as text, and its lines for the prompts. Add it to `SUBJECT_PACKS`.
2. `runtime.ts`: a `PackRuntime` with a schema for each block and its AI tools. Add it in `packs/runtime.ts`, and the
   type of its blocks to `WidgetAttrs`. It is apart so that reading a page does not load schemas.
3. `apps/web/src/packs/<field>/`: a `WebPack` with each block's view, the part of the insert dialog and the sidebar
   links. Screens of its own are routes in `router.tsx`.
4. Optional MCP tools, as in `apps/mcp/src/tools/astrodynamics.ts`.

`packs.test.ts` checks that the parts agree. A pack changes the prompts, so run the evals after adding one.

## How it fits together

- **Courses** are the unit of sharing. Members are owners, editors or viewers, and every route checks membership
  (`access.ts`). Calculators, pins, links, AI sessions and exam plans are personal.
- **Pages** store TipTap JSON. A save creates a revision (refused if it is based on an older one), gives headings and
  formulas stable ids, and updates the formula index, terms and references in the same transaction. Text for AI
  retrieval is chunked and indexed in a background job.
- **Uploads** are stored in `UPLOAD_DIR`; a background job extracts their text and indexes it.
- **Search** uses Postgres full-text search with the `simple` configuration, which works for Bulgarian and English. The
  search box needs every word; AI retrieval matches any word of the question and ranks chunks matching more words
  first, plus vector search when `VOYAGE_API_KEY` is set. Without that key, a question in Bulgarian over notes that hold
  English (or the other way) first gets its search words in the other language from a small model
  (`search-words.ts`, [ADR-014](decisions.md#adr-014-search-notes-in-both-languages)).
- **The AI portal** retrieves chunks of your notes and streams Claude's answer with `[n]` citations. Claude may call
  tools while answering (`show_orbit`, `find_calculators`, `run_calculator`); invalid tool calls go back to it with the
  error. The history sent is the latest turns within a size budget, with the sources attached to the newest message
  only, so earlier turns come from the prompt cache.
- **Single-answer AI features** (calculator review and rework, daily questions, quick checks, topic hubs, page review,
  exam plans) go through `callTool` (`services/ai-tool.ts`): the tool's answer is checked by the feature's schema, an
  invalid answer is sent back once with what was wrong (not for page review, whose answer is a whole page), and every
  call's usage is recorded. Calculator generation and PDF article drafts have their own flow.
- **Kept AI results:** page review, calculator review and rework, topic hubs and article drafts go through
  `remembered` (`services/ai-results.ts`), which keeps each result in memory for 15 minutes per user and exact request
  (including the page revision or calculator spec), shares a request still running, and never keeps a failure. The
  response carries `rememberedAt`; `?fresh=1` makes a new one. The web shows it with `KeptResult`.
- **Prompts** live in `services/prompts.ts`, built from shared pieces: the math style, physical constants as
  constants, and the rule that notes, pages and files are data, not instructions. `prompts.test.ts` checks that every
  prompt keeps them.
- **Every Claude call** goes through `claude-client.ts`, which checks the user's daily budget, logs the call (images
  left out) and maps API errors to messages.
- **Orbits** are computed from the starting orbit and the elapsed time, not stepped frame by frame, so long runs do not
  drift. Tests check the propagation against numerical integration (to a metre after more than an orbit) and the J2
  rates against integration with the full J2 acceleration (within 1% over 20 days). Derived values use the same formulas
  as the pack's *Elliptical orbit* calculator (`ORBIT_CALCULATOR`) in plain code, so orbit-only pages do not load
  math.js. The transfer diagram does the same with `HOHMANN_CALCULATOR` (`packages/orbit/src/transfer.ts`, tested to
  give the same numbers). TLEs are read by `parseTle` (`packages/orbit/src/tle.ts`), checked against a published ISS
  TLE; the viewer turns their mean elements into a two-body orbit and does not run SGP4. Orbit and transfer blocks are *diagrams* (`isDiagram`): they carry no calculator spec. In the
  editor a block's fields travel in one attribute, `data` (`components/editor-doc.ts` converts); pages store them on the
  block itself.
- **Days** are counted in each user's time zone (`user.timezone`, `localDate()` in `packages/study/src/time.ts`).

- **Formulas** are compiled once (`calculator-code.ts`): one table gives each function and operator its meaning in the
  app, JavaScript, Python and Excel. `formula-parity.test.ts` compares all four
  ([ADR-010](decisions.md#adr-010-one-meaning-for-a-formula)).
- **Query keys** of the web app are all in `lib/queryKeys.ts`; lint refuses them elsewhere.
- **A screen is ready** when `main` carries `data-ready` with its route: its code and first requests are done.

### Logs

`log` (`apps/server/src/log.ts`) writes an event name with fields: JSON lines in production, readable ones otherwise.
Each request has an id, sent back as `x-request-id`, written on every line it causes and shown in *Something went wrong
(reference 1a2b3c4d)*, so `grep 1a2b3c4d` finds what happened. Failed requests are always logged, by route pattern;
`LOG_LEVEL=debug` logs all of them. The web app sends its unexpected errors to the same log (`lib/reports.ts`).

Never log notes, answers, prompts, file names, emails or addresses with ids. Pass errors through `errorFields`: it
drops the query and values of database errors and the quoted parts of messages.

### File upload requests

Send `POST /api/files?courseId=<uuid>` with optional `&pageId=<uuid>`. Use multipart fields
`files` and optional `lectureNumber`. Update direct clients and reload older web tabs when
deploying this change. Body-only targets and duplicate target fields in the body return 400.

The server validates editor access and page ownership by the course before Multer can open a file.
It repeats these checks after the transfer to catch membership changes and page moves. A rejected
post-transfer validation removes staged files. See the [upload tests](../apps/server/src/routes/upload-access.integration.test.ts).

## Shared helpers

Do each of these in one place, and reuse it:

| Helper | Where | For |
|---|---|---|
| `issuesText` | `@nc/format` | A zod error as one line |
| `fileSlug` | `@nc/format` | A download's file name |
| `parseCalculatorJson` | `@nc/calc` | A calculator from JSON text |
| `markdownBlocks`, `tidyLatex` | `@nc/doc` | AI text and formulas saved to pages |
| `sendAs` | server `http.ts` | Download headers |
| `localeInput` | server `http.ts` | The UI language in a request |
| `isUniqueViolation` | server `db/index.ts` | A duplicate-key error |
| `callTool`, `fromSchema`, `invalidAnswer` | server `services/ai-tool.ts` | Calling Claude with a tool and checking its answer |
| `withoutImages` | server `services/claude-client.ts` | A request as logged |
| `formatCost`, `useDayLabel`, `todayLocal` | web `lib/format.ts` | Costs and days |
| `LectureLabel`, `OriginalLink` | web `components/LectureLinks.tsx` | Links to a lecture and its original |
| `Button` (`busy`), `Spinner` | web `components/ui.tsx`, `components/feedback.tsx` | A button that is working |
| `Skeleton`, `SkeletonList`, `SkeletonCards`, `SkeletonPage` | web `components/feedback.tsx` | Placeholders while data loads |
| `keys`, `studyKeys` | web `lib/queryKeys.ts` | Query keys, and what a change refreshes |
| `forEditor`, `fromEditor` | web `components/editor-doc.ts` | A page on its way in and out of the editor |
| `log`, `errorFields` | server `log.ts` | Logging without private text |
| `Thinking` | web `components/feedback.tsx` | An AI answer before its first words, or its current step |
| `useToast`, `useConfirm` | web `components/FeedbackProvider.tsx` | "Saved" messages (with Undo), and a question before an action that cannot be undone |
| `usePageTitle` | web `components/feedback.tsx` | The browser tab's title |
| `useConnection`, `reportReachable` | web `lib/connection.ts` | Offline, or the server not answering (`ConnectionBanner` shows it) |

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Web and server in watch mode |
| `pnpm lint` | Biome lint and format check (`pnpm format` fixes formatting) |
| `pnpm typecheck` | Type-check every package |
| `pnpm test` | All tests: shared, server, browser |
| `pnpm coverage` | Shared and server tests with coverage, failing below the minimums |
| `pnpm build` | Build everything; the server then serves `apps/web/dist` |
| `pnpm db:generate` | Create a migration after changing `apps/server/src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations |
| `pnpm --filter @nc/web bundle-report` | After a build: the JavaScript each route downloads (gzip) |
| `pnpm --filter @nc/server bench` | Time page view, save, search and more on a seeded course in the test database |
| `pnpm docs:check` | Check the documentation's links and anchors (CI runs it) |
| `pnpm skills:pack` | Zip each Claude skill in `skills/` into `dist/skills`, to upload in Claude Desktop |
| `pnpm docs:screenshots` | Retake the screenshots in `docs/images` from sample data (needs the test database); check them before committing |

## Change workflow

### Windows and dependencies

Use the Node version from the [quick start](../README.md#quick-start) and pnpm pinned in
[package.json](../package.json). In PowerShell compare `Get-Command pnpm -All` with
`corepack.cmd pnpm --version`. Nested scripts resolve pnpm from PATH. If they disagree, correct
the current session's PATH before changing project settings. See the [Windows run](audits/phase-0-local-baseline.md)
for the observed profile restriction and browser timeouts.

Start with `pnpm install --frozen-lockfile`. For intentional dependency changes use the narrowest
workspace scope, review the lockfile diff and check bundle or runtime impact. Keep unrelated upgrades separate.

### Schema and fixtures

1. Change the Drizzle schema, run `pnpm db:generate` and review SQL and metadata together. Keep applied
   migrations intact. Plan data preservation and recovery before any destructive operation.
2. Verify the local target before `pnpm db:migrate`. Server startup warns about pending migrations.
   Check both a clean test database and representative synthetic existing rows when upgrading data.
3. Use unique synthetic users and courses with the test helpers. Clean up fixtures and avoid relying
   on test execution order. Include owners, peers and outsiders where relevant.

### Review and continuous integration

Keep each proposed PR independently reviewable. Include the problem, scope, verification, any
migration steps and screenshots for visible changes. Link the relevant issue or decision.
The [CI workflow](../.github/workflows/ci.yml) installs locked dependencies, runs lint, documentation
checks and type checking, migrates the test database, installs Chromium, runs coverage and browser
tests, then builds. Record remote CI separately from local results.

For changes affecting [performance](#performance), compare before and after on the same machine,
fixture and build mode. Record compressed route size or median latency and explain regressions.
Agree on a budget from repeatable measurements before adding a new CI threshold.

## Running in production

One server process serves both the API and the built web app.

1. Set the environment (see [configuration](configuration.md)):
   - `NODE_ENV=production`;
   - `BETTER_AUTH_SECRET` to a long random string (`openssl rand -base64 32`);
   - `BETTER_AUTH_URL` and `WEB_ORIGIN` to the address people open, for example `https://notes.example.com`;
   - `DATABASE_URL`, `UPLOAD_DIR` and, for AI, `ANTHROPIC_API_KEY` with a sensible `AI_DAILY_TOKEN_LIMIT`.
2. Build and migrate: `pnpm install`, `pnpm build`, `pnpm db:migrate`.
3. Start it: `pnpm --filter @nc/server start` (port `PORT`, 3001 by default), behind HTTPS.
4. Back up both the database and `UPLOAD_DIR`; a database backup alone has no file contents. Users can also download
   their own [backup](guide.md#backup).

Run `pnpm db:migrate` again after every update, before starting the new version. The server does not apply
migrations itself; at start it names any it is missing (in development too, after pulling a branch with one).

## Tests

Start with the [local setup](../README.md#quick-start). Check that both database targets are local and
distinct without printing connection strings. Use synthetic data. Missing test configuration can skip
integration tests, so check the runner's skipped count.

| Layer | Where | Runner | Covers |
|---|---|---|---|
| Unit | `packages/*/src/**/*.test.ts` | Vitest | Calculator engine and unit checks, formulas the same in every export, orbit maths, documents, math text, study plans, file formats |
| Unit | `apps/server/src/**/*.test.ts` | `node --test` (tsx) | AI helper and prompts, each AI feature against a stand-in for Claude, search queries, costs |
| Integration | `apps/server/src/**/*.integration.test.ts` | `node --test` (tsx) | The API on the test database, one file per area |
| Unit and integration | `apps/mcp/src/*.test.ts` | `node --test` (tsx) | The MCP tools through an MCP client, against the API on the test database |
| End to end | `apps/web/tests/e2e` | Playwright | Journeys in a real browser against the real API, with Claude mocked |
| Prompt evals | `apps/server/evals` | `pnpm evals --run` | The AI features against the real Claude API; on request, not in CI (see below) |
| Journey audits | `apps/web/tests/audit` | `pnpm --filter @nc/web audit` | Walkthroughs that record actions, scrolling and requests at desktop and 360 px on synthetic data, without pass or fail; results in `apps/web/test-results/audit/`; not in CI |

Setting up once:

1. Create the test database: `docker compose exec db createdb -U nc notecyclopedia_test`.
2. Set `NC_TEST_DATABASE_URL` in `.env` (see `.env.example`); its name must end in `_test`. The tests migrate it.
3. Install the browser: `pnpm --filter @nc/web exec playwright install chromium`.

The browser tests start their own servers on ports 3101 and 5273, so they run next to `pnpm dev`. CI sets up the
database and browser itself.

Server test files are found by name, so a new one runs without being listed. Each runs in its own process, in parallel.
Integration tests use `apps/server/src/testing/`:

- `database.ts` points the server at the test database, never at Claude, and migrates under a lock.
- `api.ts` starts the API for one test file, signs users up, calls the API as them (`send`, `ok`), makes courses,
  pages, uploads and calculators, and removes what those users made at the end. Background jobs are off unless a test
  asks for them.
- `contract.ts` checks every successful answer against the types the web app gives it in `apps/web/src/lib/api.ts`, read
  with the TypeScript compiler. A route that drops, renames or retypes a field the web app reads fails its test. So the
  type in `api.ts` is the contract: change it there, and there is no second schema to keep. All of its routes are
  asked for by some test; `contract.integration.test.ts` has the ones no other test needs.
- `claude.ts` is a local stand-in for the Anthropic Messages API, plain and streamed. With `claudeEnv(fake)` the API calls
  it through the real SDK, so a test covers the chat route, tool rounds, the usage log and the budget.

The web app has no unit tests of its own: its logic lives in the packages, and the browser tests cover the screens.
Browser tests import `test` from `fixtures.ts`, whose `page.goto` waits until the screen is ready; after a click that
opens another screen, call `screenReady(page, '/route')`.

### Package tests in Docker or WSL

Where Windows Application Control blocks vitest's native module, run them in a container, which needs only Docker. The
named volumes keep Linux dependencies apart from the ones in your folder:

```powershell
docker run --rm -v "${PWD}:/src:ro" -v nc-package-tests:/work -w /work node:22 bash -c "corepack enable && tar -C /src --exclude=node_modules --exclude=dist --exclude=uploads --exclude=.env --exclude=.git -cf - . | tar xf - && pnpm install --frozen-lockfile && pnpm test:packages"
```

In WSL, clone the repository inside the Linux file system and run `pnpm install` and `pnpm test:packages`. The formula
comparison uses `python3` and LibreOffice (`soffice`) when they are there and skips that part when not.

### Verification by change

| Change | First check |
|---|---|
| Markdown | `pnpm docs:check` and review links and instructions |
| A package | `pnpm test:packages`, or `pnpm exec vitest run packages/calc` for one |
| Server route | From `apps/server`, run `node --import tsx --test src/routes/ai-visibility.integration.test.ts`, substituting the relevant file |
| MCP | `pnpm --filter @nc/mcp test` |
| Web | `pnpm --filter @nc/web exec playwright test` with the relevant spec path, then inspect desktop and 360 px layouts |

For code changes, follow focused checks with `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`.
Use [coverage](#coverage) for the CI thresholds. Record failures before retrying. To investigate browser
timeouts, run `pnpm --filter @nc/web exec playwright test --last-failed --workers=1` immediately after the
failure. Report any changed timeouts or worker counts. See the [Windows baseline](audits/phase-0-local-baseline.md)
for local tooling issues observed in December 2026.

### Prompt evals

Tests stub Claude, so a prompt change that makes answers worse, or a request the API rejects, still passes them (an
article draft that forced its tool call failed for every user; only a real call showed it). The evals send fixed inputs
through each feature's real prompt, request and parsing code to the real API and check the answers automatically:
formulas present, the right number from a generated calculator, the notes' language kept, the math style followed,
an earlier quiz question not repeated.

- `pnpm evals` lists the cases and what a run costs, without calling the API (about $0.07 measured for the first ten;
  the five that read a course cost $0.063).
- `pnpm evals --run` runs them all; `pnpm evals --run article quiz` only the cases whose id contains a word given.
- Run them before and after changing a prompt, a request (model, `tool_choice`, limits) or the parsing of an answer.
  Each case says PASS or FAIL with the failing checks, and whether it got better or worse than the last run (kept in
  `apps/server/evals/.last-run.json`, not committed).

They use `ANTHROPIC_API_KEY` and the models configured in `.env`, so they test what the app would send. Calls go
straight to the API: not to the usage log or anyone's daily budget. A case is one entry in `evals/cases.ts`, with its
fixed input in `fixtures.ts` and checks from `checks.ts` (which has its own unit tests).

Chat, daily questions and topic hubs read the notes, so their cases (`database-cases.ts`) make a small course in the test
database and remove it afterwards. They need `NC_TEST_DATABASE_URL`, are skipped without it, and never open
`DATABASE_URL`. `database-cases.test.ts` runs them with made-up answers, good and bad, to check the checks.

### Coverage

`pnpm coverage` prints a summary, writes an HTML report for the packages to `coverage`, and fails below
the minimums in `vitest.config.ts` and the server's `test:coverage` script. Keep the minimums a little
under the current numbers. Node counts comment lines in TypeScript as uncovered, so the server's per-file line numbers
read low for well-commented files; its branch and function numbers are exact.

## Performance

Measure with the bundle report and the benchmark above. The last measurements, on a desktop with the production build
(JavaScript gzip) and the test database (median of 40 runs, 150 pages of about 11 kB), in November 2026:

| | Before Phase 7 | After Phase 7 (#17, #25) |
|---|---|---|
| App shell (every page) | 168 kB | 143 kB, plus 12–14 kB for the active language |
| Reading a page, beyond the shell | 330 kB | 90 kB |
| AI portal, beyond the shell | 401 kB | 120 kB |
| Search, 150 pages | 163 ms | 15 ms |
| Search, 600 pages | | 22 ms |
| Open a page / references / formula card | 3 / 4 / 7 ms | unchanged |
| Save a page | 56 ms | unchanged |
| Orbit diagram playing, with J2 and ground track | 60 fps | unchanged |

First visit on a phone, 24 December 2026 (Playwright, Pixel 5, CPU slowed four times, 1.6 Mbit/s with 150 ms delay,
production build on one machine, median of 5, web fonts blocked):

| | Before | Files compressed | KaTeX on its own too |
|---|---|---|---|
| Home | 6.2 s, 919 kB | 2.7 s, 262 kB | 2.6 s, 203 kB |
| A lecture's first text | 6.6 s, 940 kB | 3.15 s, 279 kB | 2.7 s, 275 kB |
| Its formulas | 6.6 s | 3.1 s | 3.2 s |

Home on a larger library (3 courses, 180 pages, 60 uploads, 30 calculators, 6 pinned formulas), 2 January 2027,
development server, median of 5 (`home-requests.spec.ts` in the journey audit):

| | Before | After |
|---|---|---|
| Cold visit, API requests and response bodies | 12, 60 kB | 12, 24 kB |
| Reload on the phone network above, app code cached | 5.42 s | 5.36 s |
| Back to Home within 15 s / after | 0 requests / 10, 60 kB | 0 requests / 10, 24 kB |
| Files, Calculators opened from Home | 1 and 2 requests | unchanged |

What keeps it fast:

- The build writes Brotli and gzip copies of its files and the server sends them (`web-files.ts`).
- KaTeX is fetched alongside a page, not before it; for a moment on a first visit, formulas show as LaTeX.
- Formulas are compiled once: one plot of the orbit calculator takes 0.9 ms instead of 21 ms.

- Pages are read without the editor, which loads only to edit. The Markdown renderer, the calculator engine (math.js)
  and orbit diagrams load only when needed, and each language's UI text is its own file.
- The calculator engine is math.js built from only the parsing, units, operators and functions calculators use
  (94 kB gzipped instead of 181 kB). A function added to the exports (`calculator-code.ts`) must be added to
  `calculator-math.ts` too; `calculator-math.test.ts` runs every one against the exported JavaScript.
- Search reads a stored, indexed `search_vector`.
- Home asks for the few pages and uploads it shows, under their own query keys. It keeps the full calculator list,
  which the library and a lecture's tools reuse.
- A chat answer nobody reads any more (tab closed, or another question asked) stops Claude too.
- Built files are cached for good (their names change with each build); a page open across an update reloads once.
- Before adding a large dependency, check the route bundles with `vite build --manifest`: heavy parts should load only
  on the screens that use them.

## Security

- Never commit `.env`, keys or database dumps.
- Notes, pages and files are passed to Claude as data, never as instructions (checked by `prompts.test.ts`).
- Uploads are served with the type of their extension, and only safe types inline.
- Tests refuse any database whose name does not end in `_test`, and never call Claude.
- Prompt logs can hold private material; only `ADMIN_EMAILS` can read them, and they expire.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot find package …` when tests or the server start | `pnpm install` (a dependency change can leave links out of date). |
| Tests say `NC_TEST_DATABASE_URL must point to a dedicated database ending in _test` | Create the test database and set the variable (see [Tests](#tests)). |
| Browser tests fail to start | Install Chromium (step 3 above), and check that ports 3101 and 5273 are free. |
| AI buttons say AI is not configured | Set `ANTHROPIC_API_KEY` and restart the server. |
| AI requests are refused with a daily limit message | `AI_DAILY_TOKEN_LIMIT` was reached; it frees up over 24 hours. |
| Create wiki article finds no text | The PDF is scanned; run OCR on it first. |
| Database not running | `pnpm db:up` starts it; `docker compose stop db` stops it. |
