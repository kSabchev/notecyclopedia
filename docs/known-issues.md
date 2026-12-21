# Known issues

Snapshot from 22 December 2026. Preserve identifiers when linking a fix or moving a report to GitHub.
Update the status and evidence together. A local pass alone does not establish a merged fix.

| ID | Priority or impact | Status | Evidence needed to close |
|---|---|---|---|
| F-01 | High · hidden AI sources | Merged in [#66](https://github.com/kSabchev/notecyclopedia/pull/66) | [Visibility tests](../apps/server/src/routes/ai-visibility.integration.test.ts) passed |
| F-02 | Medium · calculator names and IDs in search | Merged in [#67](https://github.com/kSabchev/notecyclopedia/pull/67) | [Search tests](../apps/server/src/routes/search.integration.test.ts) passed |
| F-03 | Medium · retained plan access | Merged in [#68](https://github.com/kSabchev/notecyclopedia/pull/68) | [Membership tests](../apps/server/src/routes/plan-membership.integration.test.ts) passed |
| F-04 | Hardening · uploads before role check | Pending integration | Merge with passing [upload tests](../apps/server/src/routes/upload-access.integration.test.ts) |
| ENV-01 | Local lint · ignored editor settings | Open locally | Clean lint with the developer's settings preserved |
| TEST-01 | Browser timing · timeouts under load | Intermittent | Repeatable default runs including the 51-upload case |

See the [authorization review](phase-0-authorization-review.md) and [local verification record](phase-0-local-baseline.md).
Use the [handoff](ai-handoff.md) to choose the next task.
