# Technical decisions

This log explains choices that affect future changes. See [development](development.md#how-it-fits-together)
for implementation details. When a decision changes, record the date, reason, trade-off and replacement.

## ADR-001 Keep the shared package together

Existing direction, recorded 21 December 2026. Calculator, document and study logic stay in
`@nc/shared` while the applications can reuse them directly. This avoids extra build and release steps.
The trade-off is a broader package whose imports need care. Revisit when a second subject or an external
consumer needs an independent package. See the [roadmap](roadmap.md#reuse-and-modularity-deferred).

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
