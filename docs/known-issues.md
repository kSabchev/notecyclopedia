# Known issues

Snapshot from 23 December 2026. Preserve identifiers when linking a fix or moving a report to GitHub.
Update the status and evidence together. A local pass alone does not establish a merged fix.

| ID | Priority or impact | Status | Evidence needed to close |
|---|---|---|---|
| F-01 | High · hidden AI sources | Merged in [#66](https://github.com/kSabchev/notecyclopedia/pull/66) | [Visibility tests](../apps/server/src/routes/ai-visibility.integration.test.ts) passed |
| F-02 | Medium · calculator names and IDs in search | Merged in [#67](https://github.com/kSabchev/notecyclopedia/pull/67) | [Search tests](../apps/server/src/routes/search.integration.test.ts) passed |
| F-03 | Medium · retained plan access | Merged in [#68](https://github.com/kSabchev/notecyclopedia/pull/68) | [Membership tests](../apps/server/src/routes/plan-membership.integration.test.ts) passed |
| F-04 | Hardening · uploads before role check | Merged in [#69](https://github.com/kSabchev/notecyclopedia/pull/69) | [Upload tests](../apps/server/src/routes/upload-access.integration.test.ts) passed |
| UX-01 | High · first course setup | Merged in [#70](https://github.com/kSabchev/notecyclopedia/pull/70) | New students can upload or save their first note |
| UX-02 | High · hidden reference destination | Merged in [#70](https://github.com/kSabchev/notecyclopedia/pull/70) | Linked heading clears the mobile header |
| UX-03 | Medium · wide formula | Merged in [#70](https://github.com/kSabchev/notecyclopedia/pull/70) | Students can see or discover the entire equation |
| UX-04 | Medium · ambiguous solutions | Merged in [#70](https://github.com/kSabchev/notecyclopedia/pull/70) | Distinguish practice and calculator results |
| UX-05 | Medium · contradictory lecture card | Merged in [#70](https://github.com/kSabchev/notecyclopedia/pull/70) | Only truly empty lectures show the empty message |
| UX-06 | Medium · floating shortcut | Merged in [#70](https://github.com/kSabchev/notecyclopedia/pull/70) | All pages is fully clickable on phones |
| UX-07 | Medium · first exam question below screen | Merged in [#76](https://github.com/kSabchev/notecyclopedia/pull/76) | [Plan test](../apps/web/tests/e2e/plan-study.spec.ts) checks the first short question and Show answer at 360 px and unchanged desktop scroll. |
| UX-08 | Medium · no retry on temporary lecture failure | Merged in [#76](https://github.com/kSabchev/notecyclopedia/pull/76) | [Reader test](../apps/web/tests/e2e/first-course.spec.ts) recovers from a 503 at the linked section and withholds Retry and content on a 403. |
| UX-09 | Low · unclear upload confirmation | Merged in [#76](https://github.com/kSabchev/notecyclopedia/pull/76) | [Upload test](../apps/web/tests/e2e/first-course.spec.ts) checks a visible filename receipt on phones and no stale success after rejection. |
| SCI-01 | Medium · out-of-range values look ordinary | Fixed locally in the app | [Browser test](../apps/web/tests/e2e/practice.spec.ts) checks both limits, inclusive bounds and clearing the field. |
| SCI-02 | Medium · infinite radius returns zero | Fixed locally | [Engine tests](../packages/shared/src/calculator.test.ts) reject either infinity and omit the substitution. |
| SCI-03 | Medium · scale mismatch can pass a dimension check | Fixed locally for simple formulas | [Scale checks](phase-1-scientific-audit.md#unit-scale) flag the mislabeled speed and leave explicit conversions alone. Ambiguous expressions still need review. |
| ENV-01 | Local lint · ignored editor settings | Merged in [#75](https://github.com/kSabchev/notecyclopedia/pull/75) | `pnpm lint` passed on 383 files after excluding only `.vscode/settings.json` in Biome. Personal settings were preserved. |
| TEST-01 | Browser timing · timeouts under load | Monitor CI | The [51-file fixture](../apps/web/tests/e2e/small-fixes.spec.ts) now uses four requests. Median local test duration fell from 41.1 s to 9.3 s. The separate offline bookmark race was addressed in [#75](https://github.com/kSabchev/notecyclopedia/pull/75). |

TEST-01 also affected the exam scope step once during a concurrent build.
The [isolated and full retries](ai-handoff.md#phase-1-verification-and-presentation-local)
passed. The cause remains unconfirmed.

See the [Phase 1 audit](phase-1-student-ux.md) for UX-07 through UX-09 and
the [Phase 0 audit](phase-0-student-ux.md) for UX-01 through UX-06.
Earlier records include the [authorization review](phase-0-authorization-review.md) and [local baseline](phase-0-local-baseline.md).
Use the [handoff](ai-handoff.md) to choose the next task.
