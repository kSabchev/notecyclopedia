# Known issues

Snapshot from 21 December 2026. Preserve identifiers when linking a fix or moving a report to GitHub.
Update the status and evidence together. A local pass alone does not establish a merged fix.

| ID | Priority or impact | Status | Evidence needed to close |
|---|---|---|---|
| F-01 | High · hidden AI sources | Fixed in `3b0b661`, pending integration | Merged change with passing [visibility tests](../apps/server/src/routes/ai-visibility.integration.test.ts) |
| F-02 | Medium · calculator names and IDs in search | Open | Two members see only their own calculators |
| F-03 | Medium · retained plan sharing | Open | Removed sender denied, authorised pair succeeds |
| F-04 | Hardening · uploads before role check | Open | Denied upload writes nothing, editor upload succeeds |
| ENV-01 | Local lint · ignored editor settings | Open locally | Clean lint with the developer's settings preserved |
| TEST-01 | Browser timing · timeouts under load | Intermittent | Repeatable default runs including the 51-upload case |

See the [authorization review](phase-0-authorization-review.md) and [local verification record](phase-0-local-baseline.md).
Use the [handoff](ai-handoff.md) to choose the next task.
