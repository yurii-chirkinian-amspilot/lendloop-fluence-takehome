# Developer Convex AI-files reproducibility fix

Date: 2026-12-10
Branch: `agent/developer`
Config commit: `7819146` (`chore: disable Convex AI file generation`)

## Narrow change

Added only root `convex.json`:

```json
{
  "$schema": "./node_modules/convex/schemas/convex.schema.json",
  "aiFiles": {
    "enabled": false
  }
}
```

The schema path is the one documented and installed by pinned Convex CLI `1.51.2`. The setting disables Convex AI-file prompts, generated instruction files, and governance-pointer edits during `convex init` and `convex dev`.

No `AGENTS.md`, README, product source, workflow, evidence, QA/Reviewer report, acceptance checklist, or task-board file changed.

## Committed clean-archive reproduction

The following was executed from a fresh `git archive 7819146` extraction, not from the working tree:

1. Recorded the SHA-256 of tracked `AGENTS.md` and an inventory of assistant-instruction artifacts.
2. Ran `npm ci` successfully.
3. Ran `CONVEX_AGENT_MODE=anonymous npx convex init`.
4. Set placeholder-only `CLERK_JWT_ISSUER_DOMAIN`, `AUTOMATION_SHARED_SECRET`, and `N8N_WEBHOOK_BASE_URL` values on the disposable anonymous deployment.
5. Ran `CONVEX_AGENT_MODE=anonymous npx convex dev --once` successfully.
6. Compared governance and generated output, then removed the complete temporary archive/deployment state.

Results:

- nine Convex indexes added successfully;
- `AGENTS.md` remained byte-identical, SHA-256 `cd8c1f99884f4cfed48e1b6ddbbcd4f40be25b019f287b0834d7406503321b96` before and after;
- `CLAUDE.md` remained absent;
- the complete pre/post assistant-instruction artifact inventory was identical;
- all five `convex/_generated` files were byte-identical to the repository;
- no local deployment, environment, database, or generated-instruction residue remained in the worktree.

## Repository gates

| Check | Result |
| --- | --- |
| `npm ci` | PASS; 513 installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 35/35 across 3 files |
| `npm run build` | PASS; 9 routes and proxy |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| `git diff --check` | PASS |
| tracked/worktree/history key-pattern scans | PASS; zero matches |
| prohibited-path diff check | PASS; zero changes |
| local residue scan | PASS; zero matches |

## Limits and requested review

This evidence uses only Convex anonymous local agent mode and placeholder values. No account-backed Convex initialization, live Clerk/browser session, hosted Convex-to-n8n execution, or production deployment was run or claimed.

Reviewer should verify `convex.json`, rerun the committed clean-archive sequence, and confirm that current Convex CLI no longer mutates `AGENTS.md` or creates `CLAUDE.md`/other instruction residue.
