PASS

# Developer Phase 1 focused re-review

## Scope

I reviewed the complete corrected `docs/PRD.md`, `docs/architecture.md`, `docs/acceptance-checklist.md`, and `orchestration/handoffs/pm-phase1-correction.md` against all three findings in `orchestration/handoffs/developer-phase1-review.md`. This turn contains contract review only and no feature implementation.

## Finding closure

### 1. Authenticated profile provisioning — CLOSED

The authenticated dashboard shell now owns one no-argument `profiles.ensureCurrent` call after Clerk authentication and waits before profile-dependent work. Convex derives the Clerk subject, rejects missing identity, preserves an existing profile, and creates only `{ role: "user", trustedLender: false }` for a missing profile. Other protected functions reject missing profiles.

The indexed subject read and insert share one Convex mutation. The contract correctly treats the index as logically, not declaratively, unique and requires a concurrent-first-call test proving one profile ID and one stored record. Browser callers cannot provide subject, role, or trusted status. `AC-AUTH-02`, `AC-AUTH-03`, and `AUTH-13` cover the boundary and evidence.

### 2. Server-derived write-back event IDs — CLOSED

After signature and route-schema verification, Convex must now compute and byte-compare:

- `borrowNotificationEventId(sourceEventId) = "borrow-notification:" + sourceEventId`;
- `overdueReminderEventId(loanId, reminderDate) = "overdue-reminder:" + loanId + ":" + reminderDate`.

A validly signed alternate ID rejects before lookup or side effect. The recomputed value is the transaction lookup key, while recipient and notification fields remain server-derived. The PRD and acceptance matrix require negative alternate-ID tests and repeated/concurrent effect-count tests.

### 3. Duplicate-first transaction order — CLOSED

The write-back order is now exact: check the successful processing event first; return HTTP 200 duplicate immediately if found; otherwise load and validate current authoritative state; reserve nothing on invalid first state; or atomically insert one notification and one successful processing event. The contract explicitly covers success, later loan return, and identical retry, as well as concurrent first calls and invalid-first no-reservation behavior.

## Verification evidence

- HMAC vector: PASS. Independently reproduced body length `117`, body hash `e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de`, and signature `8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd`.
- Event-ID derivation: PASS. Example outputs were `borrow-notification:source-123` and `overdue-reminder:loan-456:2025-01-01`; five contract assertions confirmed exact derivation, equality, alternate-ID rejection, and use of the recomputed lookup key.
- Duplicate-first ordering: PASS. Five ordered transaction steps, post-success state-change duplicate behavior, and invalid-first no-reservation text were asserted.
- Profile provisioning/concurrency seams: PASS. Ten assertions covered empty authenticated arguments, shell ownership/waiting, server-derived identity/defaults, unchanged repeats, indexed transactional concurrency, explicit concurrency evidence, missing-profile behavior, and PRD/checklist coverage.
- Acceptance uniqueness: PASS. `81` rows and `81` unique requirement IDs; `AUTH-13`, `REL-01`, and `REL-02` are present.
- Markdown table shape: PASS for all corrected PM documents.
- Correction diff: PASS. `git diff --check 544895b..HEAD` exited 0 and changed only PM-owned contracts/handoff plus the append-only audit.
- Secret scans: PASS. Tracked-file and all-history scans found zero credential-pattern matches.
- Worktree diff check before this review artifact: PASS and clean.

These are Phase 1 contract/static checks, not claims that application behavior or n8n workflows have executed.

## Remaining implementation conditions

- Implement the documented pure seams for event-ID construction, raw-byte canonicalization/signature verification, UTC time/date logic, and profile/write-back transactions with behavior tests.
- The n8n Builder must confirm raw-body access and exact raw-string send settings against the selected n8n version before workflow implementation. JSON parsing or reserialization is not equivalent evidence.
- Phase 2 and later runtime evidence remain pending; this PASS does not mark any `PLANNED` acceptance item as implemented.

## Full Phase 1 gate

**PASS.** The PRD, architecture, and acceptance matrix plan the complete Section 1 scope. Module/state ownership is implementable, and the signing, server-derived event-ID, profile initialization, concurrency, and idempotency contracts are precise enough for Developer and n8n Builder implementation without weakening the brief. The Lead may mark Phase 1 passed and authorize Phase 2 under the task-board sequence.
