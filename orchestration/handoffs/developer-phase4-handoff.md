# Developer Phase 4 backend handoff

Date: 2026-12-10
Branch: `agent/developer`
Core implementation commit: `8da56c4` (`feat: implement signed automation backend`)
Status: focused Content-Encoding revision awaiting new PM contract hash approval; n8n Builder must not treat this as workflow execution evidence

Focused Reviewer finding 2 fix commit: `6f7ee16` (`fix: reject encoded automation requests`)

Revised contract SHA-256 requiring PM approval:

```text
23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6
```

The Convex boundary now rejects any `Content-Encoding` header before body read/hash/parse or effects with `{"code":"CONTENT_ENCODING_NOT_ALLOWED"}`. Focused tests cover `identity`, `gzip`, and `br`, representative header casing, all three routes, unchanged database effects, and successful no-header requests. Reviewer finding 1's n8n timing harness was intentionally not changed in this branch.

## Delivered

- Shared pure Web Crypto signing/verification in `convex/automationSigning.ts`:
  - UTF-8 exact raw bytes;
  - SHA-256 body hash and HMAC-SHA256 canonical string;
  - strict timestamp/event-ID/signature grammar;
  - inclusive ±300-second freshness;
  - exact lowercase-hex decode and constant-time 32-byte comparison;
  - literal borrow-notification and overdue-reminder event-ID derivation.
- Narrow HTTP router in `convex/http.ts`:
  - `POST /automation/overdue-loans`;
  - `POST /automation/borrow-notifications`;
  - `POST /automation/overdue-reminders`.
- `convex/automation.ts` enforces exact method/path/no-query/content type, absence of Content-Encoding, signature, exact envelope/type/payload, derived ID, duplicate-first mutation order, authoritative source/state, and narrow errors.
- Borrow and reminder write-backs atomically create one recipient-scoped notification and one successful inbound activity. Concurrent/repeated calls are safe.
- Loan creation, approval, decline, and return atomically store one stable outbound source event before scheduling delivery.
- Outbound delivery signs the exact minimal envelope, records success or a narrow failure, and performs at most three same-ID attempts. Network failure cannot roll back the loan.
- Schema stores the committed status snapshot and narrow delivery attempt state needed for stable source events and visible failure evidence.
- README now distinguishes completed Convex automation from the still-pending n8n workflow implementation and documents backend environment setup.
- No optional activity UI/query was added.

The exact n8n-facing implementation contract is:

- `orchestration/handoffs/developer-phase4-automation-contract.md`

## Behavior evidence

`tests/automation.test.ts` has 13 tests covering:

1. the approved 117-byte fixed SHA/HMAC vector;
2. strict header grammar, valid signature, 300-second acceptance, 301-second stale/future rejection, bad/malformed signatures, exact path binding, and raw-byte reserialization failure;
3. valid signed overdue scan with the exact minimized server projection;
4. unsigned, wrong-method, wrong-content-type, query-string, malformed, stale/future, type, body/header, top-level schema, and payload rejection;
5. validly signed alternate borrow and reminder write-back IDs rejected before effects;
6. repeated/concurrent borrow write-back with one notification/activity and duplicate responses after loan state changes;
7. status-notification recipient/kind/content derived from the source event and loan;
8. missing-source invalid-first behavior with no reservation;
9. reminder invalid-first no reservation, concurrent first success, one notification/activity, return-after-success, and duplicate-first retry;
10. stable source events and recipients for creation, approval, decline, and return;
11. exact minimal signed outbound envelope and successful delivery state;
12. simulated network failure preserving the domain loan while three bounded same-ID attempts leave visible retry/failure state;
13. Content-Encoding rejection across all three routes for `identity`, `gzip`, and `br`, with representative header casing, zero effects, and retained no-header success.

The complete suite passed 33/33 tests across three files, retaining all Phase 2/3 authorization and UI-policy behavior.

## Verification results

| Command/check | Result |
| --- | --- |
| `npm ci` | exit 0; 513 installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm test` | exit 0; 3 files, 33/33 tests |
| `npm run build` | exit 0; nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | exit 0; 0 vulnerabilities |
| `git diff --check` | exit 0 |
| tracked/history credential-pattern scans | 0 matches |
| runtime automation-secret literal scan | 0 matches in application/Convex source |
| changed `n8n/**` paths | 0 |
| local deployment/env/SQLite/generated-instruction residue | 0 |

## Convex native push and generation

A disposable anonymous deployment used only public placeholders:

```bash
CONVEX_AGENT_MODE=anonymous npx convex init
CONVEX_AGENT_MODE=anonymous npx convex env set CLERK_JWT_ISSUER_DOMAIN https://placeholder.clerk.accounts.dev
CONVEX_AGENT_MODE=anonymous npx convex env set AUTOMATION_SHARED_SECRET lendloop-public-local-test-secret
CONVEX_AGENT_MODE=anonymous npx convex env set N8N_WEBHOOK_BASE_URL http://127.0.0.1:5678
CONVEX_AGENT_MODE=anonymous npx convex dev --once
```

The first native typecheck exposed that Convex's isolated TypeScript invocation did not load Node's `process` ambient type in the pre-existing auth config or new automation module. File-scoped Node type references fixed the type environment without changing runtime behavior. The repeated native command then passed with all nine indexes. All five generated files were byte-identical before and after:

```text
851eef86a3042c1d95ae725d36864c01a631c6871e3205331a7dc139bf1f6bac  convex/_generated/api.d.ts
f513058549831e85376f8d19cafaf2a4a770b6eb1b859fb371141f2c9dec0d70  convex/_generated/api.js
db177073d16a4393c7a96bcdc3a2a904e88c2432d54d138ca7715cc431982c17  convex/_generated/dataModel.d.ts
2b536ee08d434dd044efe0302aeaf4ccb00cd08af10c9f8c7bc7a6734e4aa49b  convex/_generated/server.d.ts
0cdd1d842b9458d8a6f2444c35eb9929312316a384ca76a4b1d964bedde8a6f2  convex/_generated/server.js
```

Disposable backend state and generated local files were removed.

## Explicit limits

- No file under `n8n/**` was created or edited.
- No n8n workflow was imported or executed, and no Convex-to-real-n8n network call is claimed.
- The anonymous push used a public placeholder secret/base URL only. No real credential or provider data was used.
- The three HTTP routes were exercised through `convex-test`'s HTTP router; the anonymous one-shot deployment proves native preparation/push, not a persistent hosted endpoint run.
- The optional recent-activity UI/query remains intentionally omitted.

## Requested next gate

1. PM approves or returns revised contract SHA-256 `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6` in `developer-phase4-automation-contract.md`.
2. Only after that new hash approval may Builder/reviewer work rely on this revised contract.
3. Reviewer later compares workflow raw-body signing, payloads, event-ID derivation, retries, and failure behavior byte-for-byte against the Convex implementation.
