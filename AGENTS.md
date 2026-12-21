# Working on Notecyclopedia

## Start here

- Read the [handoff](docs/ai-handoff.md) for active work and the [roadmap](docs/roadmap.md) for priorities.
  Check `git status -sb`, recent commits and the relevant diff before editing. Preserve existing local work.
  Verify PR status on GitHub when it affects the task. Local changes alone do not establish merge status.
- Use the [development guide](docs/development.md) for setup, layout and tests. Consult the
  [decision log](docs/decisions.md) before changing architecture or data access.

## Product and implementation

- For feature scope use [product principles](docs/product-principles.md). For UI work follow the
  [design system](docs/design-system.md). For teaching and calculations consult
  [AI behaviour](docs/ai-behaviour.md) and [scientific standards](docs/scientific-standards.md).
  Check [security](docs/security.md) when changing permissions or data handling.
- Preserve existing user data and file compatibility. Prefer deterministic computation. Avoid unrelated
  refactors and explain new dependencies, their cost and why existing tools are insufficient.

- Prioritise student understanding of scientific and engineering lectures, interactive practice, calculators,
  worked examples and exam preparation. Lecturer tools come second.
- Follow the [README](README.md) principles. Offer hints first, keep full answers accessible, call AI only
  on request, compute numbers with the existing engines and let students keep useful results.
- Make the smallest independently testable change. Reuse existing routes, shared domain logic and UI patterns.
  Discuss major architecture changes with the user first.
- Check course access and personal ownership on the server, including search results and metadata.
  Enforce AI source visibility when selecting content, even when indexed data is stale.

## Boundaries

- Use local development services and synthetic test data. Never access production data or expose credentials,
  environment values or private notes in logs, chat, fixtures or documentation.
- Verify the test connection is local, separate from development and ends in `_test`. Use the existing AI
  stand-ins. Run paid evaluations only on explicit request.
- Do not commit, push or merge without explicit approval for that action.

## Definition of done

- Verify the requested behaviour against acceptance criteria and check adjacent workflows for regressions.
- Run relevant tests and type checks. Preserve coverage and assertions. Investigate failures and record
  any retries or skipped checks without silently relaxing thresholds.
- For UI changes inspect the running screen, including mobile, loading, empty and error states.
- Update affected documentation. Report limitations and distinguish local, tested, committed, merged
  and deployed work. Claim only states supported by evidence.

## Verification and handoff

- Reproduce bugs with a focused regression test where practical. For permissions, cover both allowed and denied
  cases. Follow the [verification guide](docs/development.md#verification-by-change).
- Report changes, commands run, failures, skipped checks and assumptions. Distinguish baseline issues from
  new failures and report retries. Update the handoff when progress or the next task changes.
- Keep changing task status out of this file. Record lasting technical decisions with their rationale in
  the decision log and update the [user guide](docs/guide.md) when user workflows change.
