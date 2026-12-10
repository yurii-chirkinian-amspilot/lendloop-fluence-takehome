# Developer Phase 3 focused fix handoff

Date: 2026-12-10
Branch: `agent/developer`
Fix commit: `e5b5c62` (`fix: allow future requests for busy tools`)
Finding: `QA-3-01` only

## Fix

`app/dashboard/page.tsx` now renders the date-range request form for every active catalog tool not owned by the current user. Current availability no longer controls form visibility.

A small pure policy seam in `app/dashboard/request-visibility.ts` encodes that UI rule:

- non-owner, unavailable today: request form shown;
- owner, available or unavailable: request form hidden.

The submitted dates still go directly to `loans.request`. No Convex source changed; strict dates, active-tool checks, ownership checks, inclusive overlap checks, and approval conflict checks remain server-authoritative.

## Regression evidence

TDD reproduced the exact UI defect before the one-line policy correction:

- focused run before fix: exit 1; 1 failed, 9 passed;
- failure: non-owned tool with `available: false` returned false instead of true;
- focused run after fix: exit 0; 10 passed.

The focused run also repeated QA's one-off current-loan scenario: a tool with an approved loan active today was reported `available: false`, a future range beginning after that loan ended was accepted, and an inclusive overlapping range was rejected. That temporary backend scenario was removed after the rerun; the retained regression test is the smaller UI-policy seam, while the existing Convex suite retains overlap behavior coverage.

The retained test also proves own-tool hiding remains in place.

## Verification

| Check | Result |
| --- | --- |
| `npm ci` | PASS; 513 packages installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 2 files, 20/20 tests |
| `npm run build` | PASS; nine App Router routes and Clerk proxy compiled |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| Static route/responsive assertion script | PASS; 14/14 checks, including all required routes, request visibility wiring, own-tool indication, request action, and the 760 px breakpoint |
| Anonymous Convex init/env-set/dev cycle | PASS; all nine indexes added |
| Generated SHA-256 before/after diff | PASS; all five generated files byte-identical |
| Real-key scans | PASS; zero tracked/history matches |
| `git diff --check` | PASS |
| Disposable deployment residue | PASS; zero `.env.local`, `.convex`, SQLite, or generated instruction artifacts |
| QA report preservation | PASS; `docs/qa-test-report.md` byte-identical to `c455f96` |
| Convex scope guard | PASS; zero Convex source/generated changes |

## Limits and retest request

No live Clerk/browser execution is claimed. Valid development Clerk/Convex credentials and a browser runtime remain unavailable, exactly as recorded by QA.

QA should retest `QA-3-01` with its documented live manual flow when provider prerequisites are available, plus the current-loan/future-range, own-tool hiding, overlap rejection, and responsive viewport checks. Phase 4 remains closed.
