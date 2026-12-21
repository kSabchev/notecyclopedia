# Access and data protection

This is the intended policy for development and review. The [authorization audit](phase-0-authorization-review.md)
records the original findings. See [known issues](known-issues.md) for exceptions and verification status.

## Course permissions

For authenticated users acting through the app, roles refer to the target course. Check the current
membership on the server for each request. The matrix describes permission to complete an operation.

| Operation | Owner | Editor | Viewer | Non-member |
|---|---|---|---|---|
| Read a course page | Yes | Yes | Yes | No |
| Create or edit course pages | Yes | Yes | No | No |
| Upload course files | Yes | Yes | No | No |
| Read another person's private calculator or metadata | No | No | No | No |
| Use an AI-hidden page as a chat source | No | No | No | No |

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
