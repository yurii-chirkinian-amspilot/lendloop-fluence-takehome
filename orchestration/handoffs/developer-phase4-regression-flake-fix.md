# Developer Phase 4 regression-flake fix

Date: 2026-12-10
Branch: `agent/developer`
Fix commit: `c484296` (`test: remove automation freshness race`)
Scope: new finding in `docs/reviews/phase4-automation-rereview.md` only

## Change

The broad signed HTTP rejection test no longer labels wall-clock timestamps at sender-created ±301 seconds as deterministic receiver-boundary evidence. It now uses honestly named `safelyStaleTimestamp` and `safelyFutureTimestamp` values at ±3600 seconds.

The test still requires HTTP 401 for both requests and now explicitly asserts that neither request creates an automation event or notification.

The separate pure verifier test remains unchanged and continues to prove exact receiver-time behavior:

- past 300 seconds: accepted;
- future 300 seconds: accepted;
- past 301 seconds: rejected with `STALE_TIMESTAMP`;
- future 301 seconds: rejected with `STALE_TIMESTAMP`.

No production source, contract, n8n path, Reviewer report, acceptance checklist, or task-board file changed.

## Stability and verification

| Check | Result |
| --- | --- |
| Broad route rejection test loop | PASS, 25/25 independent Vitest runs |
| Exact fixed-time 300/301 verifier test | PASS, 1 passed and 12 skipped |
| `npx vitest run tests/automation.test.ts` | PASS, 13/13 |
| `npm test` | PASS, 33/33 across three files |
| `npm ci` | PASS, 513 installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS, nine App Router routes and proxy |
| `npm audit --audit-level=high` | PASS, 0 vulnerabilities |
| Reviewer-report preservation | PASS, both reports byte-identical |
| Prohibited-scope guard | PASS, zero Convex, n8n, contract, checklist, or task-board changes |
| Secret scans | PASS, zero tracked/worktree/history key-pattern matches |
| `git diff --check` | PASS |

## Retest request

Reviewer should rerun the broad route rejection test repeatedly, the full automation file, and the complete suite. This branch intentionally does not alter production freshness behavior or any n8n harness/evidence.
