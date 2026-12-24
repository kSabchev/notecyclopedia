# Working on Notecyclopedia

## Start here

1. Read the snapshot in the [handoff](docs/ai-handoff.md), starting with *Decisions needed from the user*,
   and *Next up* in the [roadmap](docs/roadmap.md#next-up). Open other docs only when the task touches them.
2. Check `git status -sb`, recent commits and the relevant diff before editing. Preserve existing local work.
   Check PR status on GitHub; local changes alone do not establish merge status.
3. Use the [development guide](docs/development.md) for setup, layout and tests.

## Where things are recorded

| Kind of information | File |
|---|---|
| Future work and priorities | [roadmap](docs/roadmap.md) |
| Current state, blockers and the next task | [handoff](docs/ai-handoff.md), a snapshot of under about 80 lines |
| Evidence from finished work (checks, failures, retries) | [verification log](docs/verification-log.md) |
| Open defects | [known issues](docs/known-issues.md) |
| Merged user-visible changes and upgrade steps | [changelog](CHANGELOG.md) |
| Lasting technical decisions | [decision log](docs/decisions.md) |
| How features work for users | [user guide](docs/guide.md) |
| Point-in-time audit reports | [audits](docs/audits/) |

Keep task status out of this file.

## Before changing code

- Scope and trade-offs: [product principles](docs/product-principles.md) and the four rules in the
  [README](README.md). Students come first; lecturer tools second.
- Screens: [design system](docs/design-system.md). Teaching, prompts and calculations:
  [AI behaviour](docs/ai-behaviour.md) and [scientific standards](docs/scientific-standards.md).
- Permissions, personal data, uploads or backups: [security](docs/security.md). Architecture or data
  access: the [decision log](docs/decisions.md). Discuss major architecture changes with the user first.
- Make the smallest independently testable change. Reuse existing routes, shared logic and UI patterns.
  Preserve user data and file compatibility. Explain any new dependency, its cost and why existing tools
  are not enough.
- Check course access and personal ownership on the server, including search results and metadata.
  Enforce AI source visibility when selecting content, even when indexed data is stale.

## Commands that are easy to get wrong

- `pnpm typecheck` covers every package, including server test files, which CI also checks.
- After pulling a branch with a migration, run `pnpm db:migrate`; the server only warns about pending ones.
  If the database is down, start Docker and run `pnpm db:up`.
- After a schema change, run `pnpm db:generate` and review the SQL and metadata together.
- On Windows with Application Control, vitest has failed to load its native module; then the package
  tests run only in CI, WSL or [Docker](docs/development.md#package-tests-in-docker-or-wsl). They ran locally on 23 December 2026. Say which applied when reporting results.
- Never stage `.vscode/`. `pnpm docs:check` checks every link and `#anchor` in the docs.

## Boundaries

- Use local services and synthetic test data. Never access production data or expose credentials,
  environment values or private notes in logs, chat, fixtures or documentation.
- Check that the test database is local, separate from development and ends in `_test`. Use the existing
  AI stand-ins.
- Run paid evaluations or real Claude calls only on explicit request. After changing how a feature calls
  Claude, ask for one real run: a stand-in once hid a request every real model rejected.
- Do not commit, push or merge without explicit approval for that action.

## Definition of done

- Verify the requested behaviour against its acceptance checks and check adjacent workflows.
- Reproduce bugs with a focused regression test where practical. For permissions, test allowed and denied
  cases. Follow [verification by change](docs/development.md#verification-by-change).
- Run the relevant tests and type checks. Preserve coverage and assertions. Record failures before
  retrying, and report retries and skipped checks. Never relax a threshold silently.
- For UI changes, inspect the running screen at desktop and 360 px, including loading, empty and error states.
- Report changes, commands run, failures and assumptions. Distinguish baseline issues from new failures,
  and local, tested, committed, merged and deployed work. Claim only what the evidence supports.

## When work merges

- [ ] Tick or remove the roadmap item and add a one-line row to *Done*.
- [ ] Add a changelog entry, with any migration or upgrade steps.
- [ ] Remove fixed rows from known issues and update any ADR status.
- [ ] Add the checks that were run to the verification log.
- [ ] Update the user guide if a workflow changed.
- [ ] Replace the handoff snapshot.
