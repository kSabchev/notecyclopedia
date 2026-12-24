# Access and data protection

This is the intended policy for development and review. The [authorization audit](audits/phase-0-authorization-review.md)
records the original findings. See [known issues](known-issues.md) for exceptions and verification status.

## Temporary offline reading

The reader keeps up to five page snapshots in memory in the signed-in tab, scoped to the
session ID. It writes no notes to persistent browser storage. Only pages in the known
course list are offered. A change of session or sign-out discards the reader state.
Remote revocations cannot be observed while disconnected. Reconnecting clears the list
and active queries refresh. A denied or missing page is removed from the reader.

## Trusted device copy

Explicit confirmation stores one unencrypted lesson in local storage, including title,
plain text, user, course and page IDs and expiry. The save operation fetches the current
session and page again. No credentials or raw HTML are stored in the copy. Offline
launch uses textContent. The service worker handles failed Home and page navigations
only. It never caches API responses or substitutes for an HTTP denial.

Anyone with browser profile access can read the copy. The 24-hour limit uses the device
clock and is capped at session expiry. Expired data is removed when checked. A closed
browser cannot guarantee deletion at a specific time. Sign-out, a confirmed missing or
different account, a refreshed course list without membership and a denied or missing
page in the reader remove the copy. Revocation cannot take effect while disconnected.

## Course permissions

For authenticated users acting through the app, roles refer to the target course. Check the current
membership on the server for each request. The matrix describes permission to complete an operation.

| Operation | Owner | Editor | Viewer | Non-member |
|---|---|---|---|---|
| Read a course page | Yes | Yes | Yes | No |
| Create or edit course pages | Yes | Yes | No | No |
| Upload course files | Yes | Yes | No | No |
| Rename or delete the course, add or remove members | Yes | No | No | No |
| Add, change or remove course constants | Yes | Yes | No | No |
| Add, edit or delete a past exam | Yes | Yes | No | No |
| Read a past exam, with its problems' text and answers | Yes | Yes | Yes | No |
| Link your own calculator to a past exam problem | Yes | Yes | Yes | No |
| Share, write, edit or remove a course question | Yes | Yes | No | No |
| Practise and rate course questions (personal copy) | Yes | Yes | Yes | No |
| Delete your copy of a course question | No | No | No | No |
| Export a course pack | Yes | Yes | No | No |
| Read, answer, grade or delete another person's mock exam | No | No | No | No |
| Read another person's ratings, attempts, practice results, suggestions, plans or chats | No | No | No | No |
| Read another person's private calculator or metadata | No | No | No | No |
| Use an AI-hidden page as a chat source | No | No | No | No |

Course question copies keep each member's ratings personal. Removing a course question leaves
existing copies as personal questions. A personal backup holds only the actor's own data and the
courses they can read. A course pack holds course material without ratings, plans or chats.

Use [access.ts](../apps/server/src/access.ts) for role checks. Compare [pages](../apps/server/src/routes/pages.ts)
and [files](../apps/server/src/routes/files.ts) for route handling. The [upload target](development.md#file-upload-requests)
is checked before disk storage and again before inserting records. [Calculator reads](../apps/server/src/routes/calculators.ts) use
owner ID. [Search](../apps/server/src/routes/search.ts) also requires ownership for both tagged and
untagged calculators. See the [search regression](../apps/server/src/routes/search.integration.test.ts).

## Review boundaries

- **Authentication.** Keep protected API routes behind user authentication. MCP tokens must satisfy the
  route allowlist, token scope and ordinary resource checks. Test revoked tokens and read-only writes.
- **Ownership.** Scope personal queries to the actor, including autocomplete, search and exported metadata.
  Recheck both participants' course membership when sharing plans (F-03). Revision estimates also
  require membership. A former member's personal edits and exports may use saved plan data but must
  not resolve live course names or page titles. Recheck the destination when moving a resource.
- **AI.** Apply [source eligibility](ai-behaviour.md#source-selection) before model requests. Include
  stale indexes and attached files in regression tests. Protect prompts, traces and cached results.
- **Uploads.** Verify editor access before persistence, validate linked pages and bound file count, size
  and extraction work. Check cleanup on rejection, cancellation and parser failure.
- **Backups.** Keep personal backups separate from shareable course packs. Validate paths, archive limits
  and ownership mappings. Test failed restores with synthetic fixtures and verify no partial data remains.
- **Secrets.** Keep credentials out of examples, screenshots, issue reports and test output. Report
  suspected exposure privately with redacted evidence.

## Regression checklist

Use the [local test harness](development.md#tests). Include two users in one course, an unrelated course
and a removed member as appropriate. Verify the allowed action, the denied response, absence of private
fields and absence of unintended files, writes or model calls. Record which cases were actually exercised.
