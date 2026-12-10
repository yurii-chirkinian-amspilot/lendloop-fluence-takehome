PASS

# PM Phase 1 contract correction

## Scope

This correction responds only to the three findings in `orchestration/handoffs/developer-phase1-review.md`. It changes PM-owned contracts and the append-only audit. It contains no feature code.

## Corrected contracts

1. `profiles.ensureCurrent` now has one owner and an exact boundary.
   - The authenticated dashboard shell calls the no-argument Convex mutation after Clerk authentication and waits before protected queries.
   - Convex derives the Clerk subject, rejects unauthenticated callers, returns an existing profile unchanged, or creates one profile with role `user` and `trustedLender: false`.
   - An indexed equality read and insert share one mutation. Concurrent first calls must resolve to one profile and have explicit test coverage.
   - Callers cannot choose subject, role, or trusted status. Admin promotion remains server-side setup.
2. Convex now recomputes each write-back event ID after signature and route-schema verification.
   - Borrow notification: `"borrow-notification:" + payload.sourceEventId`.
   - Overdue reminder: `"overdue-reminder:" + payload.loanId + ":" + payload.reminderDate`.
   - The recomputed ID must exactly equal the signed envelope/header ID before lookup or side effect. Validly signed alternate IDs must reject.
3. Write-backs now use duplicate-first transaction order.
   - A prior successful event returns HTTP 200 with `duplicate: true` before mutable state is re-evaluated.
   - A first request with invalid current state returns non-2xx and stores no notification or processing event, leaving the ID unreserved.
   - Valid concurrent first calls commit one notification and one successful processing event.

## Updated artifacts

- `docs/PRD.md`
- `docs/architecture.md`
- `docs/acceptance-checklist.md`
- `.audit/lendloop-decisions.tsv`

The acceptance matrix now has 81 unique requirement IDs. Added or expanded evidence covers unauthenticated/default/repeat/concurrent profile initialization, forbidden profile inputs, shell call ownership, validly signed alternate event IDs, duplicate-first behavior after loan return, concurrent write-backs, and invalid-first no-reservation behavior.

## Decisions and unresolved items

No PM contract decision remains unresolved from the Developer review. The existing n8n raw-body and exact node-setting check remains a version-specific n8n Builder prerequisite. It is not part of these three corrections and is not claimed as verified.

## Gate status

- Focused PM correction: **PASS**.
- Developer re-review: **READY**.
- Full Phase 1 gate: **PENDING DEVELOPER RE-REVIEW**. This handoff does not claim Developer approval before it occurs.
- Phase 2: **MUST NOT START until the Phase 1 re-review passes**.
