# LendLoop agent operating contract

`docs/master-brief.md` is the immutable source of truth. Read it completely before acting.

## Scope and evidence

- Build only the requested Fluence LendLoop take-home. Do not use client repositories, client code, client data, client tokens, or screenshots.
- Never commit secrets. `.env.example` contains placeholders only; real values stay in ignored `.env` files or n8n credentials.
- Append material decisions and command results to `.audit/lendloop-decisions.tsv`; never rewrite prior rows.
- A claim is not evidence. Record commands, exit codes, test counts, import results, screenshots/traces, or committed artifacts.
- Do not claim n8n execution if only JSON parsing was performed.

## Ownership

- **PM** owns `docs/PRD.md`, `docs/architecture.md`, `docs/acceptance-checklist.md`, acceptance decisions, and scope control.
- **Developer** owns application source, Convex source, tests, package/build configuration, and application-facing documentation changes.
- **n8n Builder** owns `n8n/**` and n8n-specific documentation. It starts implementation only after the Convex contract is approved.
- **Reviewer** writes findings under `docs/reviews/**`; it does not silently modify feature code.
- **QA** owns `docs/qa-test-report.md` and generated QA evidence; it does not silently modify feature code.
- **Lead** owns sequencing, branch/worktree integration, repository/publication safety, task board, final report, and handover.

Never edit files currently owned by another active agent. Use the assigned branch/worktree. Reviewer and QA return issues to Developer with exact reproduction and expected behavior.

## Quality boundaries

- Authorization is enforced server-side in Convex on every sensitive query, mutation, action, and HTTP endpoint.
- Public tool projection must never reveal owner identity or unnecessary fields.
- Automation signing, timestamp freshness, canonicalization, idempotency, and state transitions must be exact and tested.
- Keep the implementation proportional: no payments, messaging, calendar, analytics, queues, custom role UI, or speculative abstractions.
- Use strict TypeScript and validate untrusted boundaries.
