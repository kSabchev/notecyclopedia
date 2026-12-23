# Local baseline and F-01 reproduction

21 December 2026 · Windows · Node 24.16.0 · pnpm 10.28.0

Local main was clean at `f625e7e`, matching the local origin/main reference. GitHub CLI confirmed
PRs #60–64 merged. [PR #65](https://github.com/kSabchev/notecyclopedia/pull/65) remained open.
Read its authorization review from the PR head alongside the [roadmap](../roadmap.md) and
[baseline audit](phase-0-baseline-audit.md). No branch changes or remote writes.

## Before edits

| Check | Result |
| --- | --- |
| Local PostgreSQL | Both configured loopback databases answered a read-only query and reported 35 Drizzle migration records each. Tests used the separate database ending in _test. |
| pnpm dev | HTTP 200 on API health at localhost:3001/api/health and through localhost:5173/api/health. Both 5173 and the fallback 5174 served the app. Use 5173 for the configured origin. Background jobs disabled for the API startup. |
| pnpm lint | Failed on formatting in local ignored .vscode/settings.json only. Left unchanged. |
| pnpm docs:check | Passed, 8 files. |
| pnpm typecheck and pnpm build | Passed. |
| pnpm test | 184 shared, 167 server, 10 MCP and 57 Playwright tests passed. |

Corepack needed permission to populate its cache. Nested scripts picked up an incompatible pnpm
(`ERR_PNPM_BAD_PM_VERSION`). A temporary Windows wrapper in the system temp directory
(`nc-phase0-corepack/pnpm.cmd` invoking `corepack.cmd pnpm %*`) came first on the process PATH.
The sandbox also returned `uv_os_get_passwd ENOMEM` for tsx. Startup and tests succeeded outside it.
Git warned about an unreadable global ignore file. No repository configuration or credentials changed.

## Regression evidence before the fix

Added [five integration cases](../../apps/server/src/routes/ai-visibility.integration.test.ts) and this report.
The new file passed Biome after formatting and server type checking passed. From apps/server run
`node --import tsx --test src/routes/ai-visibility.integration.test.ts` with the test database configured.
All five subtests failed on unchanged application code. Node counts the failed parent as a sixth failure.
The full suite result above predates these tests.

The fixture indexes two lectures, inserts synthetic file chunks and flips one page's visibility directly
to simulate delayed reindexing. It uses a local Claude stand-in.

- Default chat exposed both hidden markers in the prompt or event stream. Visible page, visible attachment
  and unattached file controls reached the prompt.
- Mixed explicit selection returned 200 and made one model request. The proposed policy expects 403 and zero calls.
- Topic hub targets and both course-wide and explicitly scoped exam-plan selections included the hidden page.
  These assertions exercise the selectors directly.

## F-01 implementation

1. In services/retrieval.ts reuse one SQL condition in keyword and vector queries before ranking and limits.
   Require a current same-course visible page or a current same-course file that is unattached or linked
   to a visible same-course page. Exclude missing sources. Preserve membership checks.
2. In routes/ai.ts validate explicit pages with loadPage and reject any hidden selection before creating
   a new thread or streaming. Assume no override. Keep ordinary page access unchanged.
3. Filter both UNION branches in services/topic-hub.ts and the initial page query in
   services/study/exam-plan.ts by visibility, before limits and heading lookup.
4. Added a term-only hub query and a vector-only retrieval test using synthetic 1024-dimensional
   embeddings with a mocked provider response and real PostgreSQL ranking. No migration or reindex required.

All seven cases passed locally, including HTTP 403 with zero calls for mixed explicit selection.
Node counts the parent as an eighth pass. The fix applies to newly selected sources and leaves saved
conversation history unchanged. No live model or production data used. Coverage gates, remote CI,
manual visual review and F-02 through F-04 remain unverified in this run.

## Verification after the fix

- Shared 184/184, server 175/175 and MCP 10/10 passed. Type checking, builds, documentation links,
  git diff whitespace checks and Biome on all five changed TypeScript files passed. Repository lint
  still reports only the ignored editor settings file.
- Playwright passed 42/57 with ten workers, then 55/57 with three. A serial retry passed the page
  reload case but the sequential upload and backup case still exceeded 90 seconds.
  Running `pnpm --filter @nc/web exec playwright test small-fixes.spec.ts --workers=1 --timeout=90000`
  passed all four cases in that file. Its slow test gets triple the CLI timeout. All browser cases
  passed across runs. Default-run timing remains unresolved. No test configuration changed.
