PASS

# PM Phase 4 automation contract approval

## Verdict

The Convex automation implementation and n8n-facing contract match the approved architecture without material requirement drift. The n8n Builder is **AUTHORIZED** to implement `n8n/**` against the exact contract identity below.

This is a contract and backend acceptance decision. It is not evidence that an n8n workflow exists, imports, executes, verifies a webhook, or reaches a live Convex deployment. The full Phase 4 gate remains open.

## Exact approved identity

- Backend implementation commit: `8da56c4a1fcf5063c35fdf28ae6f1ef8c346820b`.
- Contract publication commit and approval base: `2b6c90a508c7c780cc5be2251fc8999bc834fe15`.
- Contract path: `orchestration/handoffs/developer-phase4-automation-contract.md`.
- Contract file SHA-256 at the approval base: `08b3c4091b400918ad736f0c4f3a874b0d430ef9179e692ddbf3d2c348bcf0b3`.
- Product contract: `docs/architecture.md` at commit `2b6c90a508c7c780cc5be2251fc8999bc834fe15`.

Any change to route paths, headers, canonical bytes, freshness, envelope or payload fields, event-ID derivation, responses, duplicate ordering, recipient derivation, retry semantics, or secret names requires a new PM contract review before workflow implementation continues.

## Requirement-drift review

| Contract area | Decision and exact accepted behavior |
|---|---|
| Canonical signing | PASS. HMAC SHA-256 over the six-line `lendloop-v1` canonical UTF-8 string. The body hash uses exact transmitted raw bytes. Digests are lowercase hex and the canonical string has no final line feed. |
| Fixed vector | PASS. Public fixture body is 117 bytes; SHA-256 is `e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de`; signature is `v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd`. |
| Headers and freshness | PASS. The three `X-LendLoop-*` headers use strict grammar. Exactly 300 seconds past or future is accepted; 301 seconds is rejected. Signature digests are decoded and compared with a constant-time byte loop. |
| HTTP boundary | PASS. Only exact `POST`, path, no query, and `Content-Type: application/json` are accepted. Signature verification covers raw bytes before JSON parsing. Exact top-level and route payload keys are required. |
| Routes | PASS. Convex exposes `/automation/overdue-loans`, `/automation/borrow-notifications`, and `/automation/overdue-reminders`. Convex sends borrow events to `/webhook/lendloop-borrow-request`. |
| Data minimization | PASS. Borrow webhook payload has only loan ID, recipient profile ID, tool name, dates, and status. Overdue results have only loan ID, recipient profile ID, tool name, and end date. Write-backs send only source event ID or loan ID plus reminder date. |
| Server authority | PASS. Convex derives notification recipient, kind, tool name, status snapshot, overdue state, and reminder recipient from stored data. n8n cannot choose those values. |
| Route-specific IDs | PASS. Convex recomputes exact literal `borrow-notification:<sourceEventId>` and `overdue-reminder:<loanId>:<reminderDate>` values after signed schema validation and rejects an alternate signed ID before lookup or effect. |
| Duplicate-first order | PASS. A prior successful inbound event returns HTTP 200 duplicate before source or mutable loan validation. An invalid first attempt stores no notification or event. Concurrent valid first attempts commit one effect. |
| Stable source events | PASS. Creation and each committed status transition store one `borrow-event:<loanId>:<status>` outbound event with recipient and status snapshot in the domain mutation before scheduling delivery. Retry uses the same event ID. |
| Failure behavior | PASS for the Convex side. Delivery makes at most three automatic same-ID attempts with approximately one-second and two-second delays. Success or narrow `configuration_error`, `network_error`, or `http_<status>` outcome remains visible in `automationEvents`; loan state is not rolled back by delivery failure. |
| Secret boundary | PASS. Runtime secret comes from `AUTOMATION_SHARED_SECRET`; URLs come from environment configuration. No runtime secret value is in source, contract, event, notification, response, or log. `lendloop-test-secret` is only the public vector fixture. |
| n8n claims | PASS. No `n8n/**` path exists or changed. The Developer handoff explicitly withholds workflow import, execution, and real-network claims. |

## Independent evidence

The PM reproduced these checks at the approval base:

| Check | Result |
|---|---|
| `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS, exit 0 |
| `npm test` | PASS, exit 0; 3 files and 32/32 tests |
| `npx vitest run tests/automation.test.ts` | PASS, exit 0; 12/12 targeted tests |
| `npm run build` | PASS, exit 0; nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Independent OpenSSL vector | PASS; exact 117-byte hash and signature reproduced |
| Protocol/order/contract source assertions | PASS, 23 checks |
| Exact commit identity and linear ancestry | PASS |
| Source and tracked secret-pattern scans | PASS, zero matches requiring action |
| n8n ownership and no-execution-claim guard | PASS |
| `git diff --check 092ab31..2b6c90a` | PASS |

The targeted suite covers the fixed vector; strict headers; 300/301-second boundaries; bad, missing, stale, future, path-bound, and reserialized signatures; exact schemas; minimal overdue projection; alternate derived IDs; repeated and concurrent write-backs; invalid-first no-reservation; state-change-after-success duplicate behavior; server-derived recipients and content; stable source events; exact outbound bytes; success state; and three-attempt network failure state.

## Acceptance status changes

The following backend-only checklist rows now have complete evidence and are marked PASS:

- `AUTH-10`: sensitive actions use internal Convex boundaries;
- `AUTH-11`: signed HTTP endpoints reject unsigned, malformed, stale, future, schema-invalid, and state-invalid requests;
- `SEC-04`: Convex verifies automation signatures before route effects;
- `REL-01`: reminder write-backs are duplicate-first and idempotent;
- `REL-02`: borrow-notification write-backs are duplicate-first and idempotent.

All workflow-dependent `N8N-*` rows remain `PLANNED`. `SEC-01` through `SEC-03`, `SEC-05` through `SEC-10`, and `REL-03` through `REL-04` remain `PLANNED` where n8n-side or final repository evidence is still required. The 22 live Clerk/browser rows remain blocked and are not affected by this approval.

## Builder authorization and limits

The n8n Builder may now implement only the two required workflows and owned setup files against the approved identity:

1. Verify the chosen n8n version's raw webhook body access before any effect.
2. Sign the exact raw string that the HTTP Request node sends. JSON reserialization after signing is forbidden.
3. Use environment expressions or named credentials. Never export the shared secret.
4. Treat duplicate HTTP 200 responses as success. Keep non-2xx failures visible and bounded; do not silently continue.
5. Record JSON parse, fresh import, positive execution, bad-signature, stale/future, retry, and failure-path evidence truthfully. Parsing is not import or execution.

## Unresolved decisions and gate limits

No PM contract decision blocks the n8n Builder.

The Builder must still confirm version-specific raw-body and send-as-raw-string node behavior. Real environment values, a running n8n instance, workflow exports, import results, executions, and Reviewer comparison do not exist at this approval point. The optional recent-activity UI remains omitted and nonblocking.

- Convex backend contract: **PASS**.
- n8n Builder authorization: **AUTHORIZED**.
- Full Phase 4 gate: **IN PROGRESS**.
- Phase 4 cannot pass until both workflow files parse and import, signed positive and negative paths run, duplicate behavior has execution evidence, failure handling is visible, and workflow/Git secret scans pass.
