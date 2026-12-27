# Known issues

Open issues only, as of 26 December 2026. Keep each identifier when linking a fix or moving a report to
GitHub. When an issue is fixed and merged, remove its row and record it in the [changelog](../CHANGELOG.md)
under *Fixed*, with the evidence in the [verification log](verification-log.md).

| ID | Impact | Status | Evidence needed to close |
|---|---|---|---|
| TEST-01 | Browser timing · timeouts under load | Readiness checks added; monitor CI | No timeout in CI over several weeks, or a confirmed cause with a readiness check that removes it. |
| SCI-03 | Ambiguous unit conversions can pass the scale check | Simple formulas fixed in [#77](https://github.com/kSabchev/notecyclopedia/pull/77) | A rule or review step for expressions whose conversion factor is ambiguous; see the [unit scale audit](audits/phase-1-scientific-audit.md#unit-scale). |
| TEST-03 | Server tests · upload indexing times out when run together | New, 26 December 2026; seen on `main` too | Each test file's background jobs only take their own uploads, and `pnpm --filter @nc/server test` passes several times in a row. |
| PHONE-01 | Installation and offline launch untested on physical phones | Waiting for devices | Android and iOS checks recorded per the [roadmap item](roadmap.md#writing-and-keeping-your-notes). |

## Notes

- **TEST-01.** The [51-file upload fixture](../apps/web/tests/e2e/small-fixes.spec.ts) now sends four requests
  (median 41.1 s down to 9.3 s). One exam scope timeout happened during a concurrent build; the
  [isolated and full retries](verification-log.md#phase-1-verification-and-presentation) passed. The cause is
  unconfirmed. On 27 December 2026, after a Docker restart, the full suite took 2.5 min instead of 1.2 and three
  different tests timed out in each of four runs, on `main` too (`references`, `plan-study`, `mock-exam`,
  `lectures-links`, `reading-place`); each passed alone.

- **TEST-03.** `contract.integration.test.ts` and `files.integration.test.ts` both start background jobs, each with
  its own temporary upload folder, on one job queue in the test database. Run together, a worker can take the other
  file's upload, find no file (ENOENT) and mark it failed; the other test then waits 30 s and fails. On `main`
  (`b6a29cc`) the pair failed once in three runs; each passes on its own. One fix is a queue name per test process.

## Closed

F-01 to F-04, UX-01 to UX-09, SCI-01, SCI-02, TEST-02, the simple-formula part of SCI-03, ENV-01 and AI-01 are in the
[changelog](../CHANGELOG.md). Their original reports are in [audits](audits/): the
[authorization review](audits/phase-0-authorization-review.md), the [Phase 0](audits/phase-0-student-ux.md)
and [Phase 1](audits/phase-1-student-ux.md) student audits and the [scientific audit](audits/phase-1-scientific-audit.md).
