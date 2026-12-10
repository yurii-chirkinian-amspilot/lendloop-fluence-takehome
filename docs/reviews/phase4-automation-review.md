# Phase 4 automation review

## Verdict

**ISSUES**

Reviewed exact commits:

- `8da56c4a1fcf5063c35fdf28ae6f1ef8c346820b`
- `2b6c90a508c7c780cc5be2251fc8999bc834fe15`
- `a987c4704a09658d56ecf341bda513d064af0c9d`
- `82ec0d1f4937cd9ce927546af03c0d27b976dcfd`
- `954bd5dde9c16a28d8ff1871dc679a2238cda0d5`
- `dc3a4525bb2c9c5bf5e118f235fb2a3c76ecd607`

The approved contract SHA-256 independently matches `08b3c4091b400918ad736f0c4f3a874b0d430ef9179e692ddbf3d2c348bcf0b3`. The signing, route schemas, server authority, idempotency, retries, workflow imports, image pin, and most execution behavior match that contract. Two material boundary/evidence issues prevent PASS.

## Findings

### MEDIUM: the fresh Docker harness has a race in its future-301-second case and does not reproducibly prove the required boundary

**Files and nodes:** `n8n/tests/borrow-cases.mjs:52`, `n8n/tests/borrow-cases.mjs:63`, `n8n/tests/borrow-cases.mjs:80`, `n8n/evidence/phase4-integration-summary.json:19`; workflow node `Verify Raw Event and Sign Write-back` in `n8n/workflows/borrow-request-notification.json:51-60`.

**Reproduction:**

```bash
bash n8n/tests/run-docker-integration.sh
```

The independent fresh-volume run imported and published both workflows and completed the daily success, duplicate, retry, and terminal paths. It then exited 1 during borrow cases:

```text
AssertionError: future unexpectedly returned 200
```

The test computes `now` once before the positive, duplicate, bad-signature, stale, and future requests. It sends the future timestamp as `now + 301`. By the time n8n verified this run's request, the captured file modification second showed a difference of exactly 300 seconds. The workflow correctly accepts exactly 300 seconds. It then sent `borrow-notification:borrow-event:loan-future:pending` to the mock, so the case had an effect.

The committed summary says `future301Seconds: 500`, which can describe the Builder's faster run, but the harness does not establish the receiver's actual difference and is timing-dependent. The static test only searches the exported code for `Math.abs(now - timestamp) > 300`; it does not prove the runtime boundary.

A diagnostic run from a temporary archive changed only the test's future offset from 301 to 302 seconds. That run completed the remaining retry, terminal-error, database-retention, log, and cleanup checks successfully. This confirms the failure is in boundary evidence rather than the workflow's inclusive comparison, but it does not satisfy the exact 301-second requirement.

**Violated requirement:** acceptance rows SEC-07 and SEC-08; the Phase 4 gate requires reproducible positive and negative HMAC execution; the behavior-test rule requires the test to prove the claimed receiver behavior.

**Smallest fix:** Make the 300/301 n8n boundary test deterministic against the verifier's clock. For example, execute the verification Code node under an injected fixed `Date.now` in a focused test, while retaining a Docker rejection case safely beyond the boundary. If the Docker case is kept as the exact 301 test, synchronize it to the start of a Unix second and record enough receiver timing evidence to prove the request was still 301 seconds ahead when checked. Regenerate the sanitized summary from a passing fresh-volume run.

### MEDIUM: Convex does not reject `Content-Encoding`, leaving its raw-byte boundary ambiguous and inconsistent with n8n

**File and node evidence:** `convex/automation.ts:480-491`; n8n node `Verify Raw Event and Sign Write-back` at `n8n/workflows/borrow-request-notification.json:51-60`.

The n8n verifier rejects any `content-encoding` header before hashing because its runtime can decompress before exposing `req.rawBody`. The Convex verifier checks method, path, query, and exact content type, then immediately reads `request.arrayBuffer()`. It does not inspect `Content-Encoding`.

A temporary reviewer `convex-test` probe sent a validly signed plain JSON envelope with each of these headers:

```text
Content-Encoding: identity
Content-Encoding: gzip
Content-Encoding: br
```

All three requests returned HTTP 200. The temporary test was removed after execution. This proves the application boundary itself does not enforce an encoding rule. Platform or proxy decoding may differ from `convex-test`, which is the ambiguity a raw-byte signature protocol must avoid. It also makes the two receiver implementations inconsistent.

No unsigned bypass was found: the accepted probe still required a valid signature. The risk is representation ambiguity and environment-dependent verification, so severity is MEDIUM rather than HIGH.

**Violated requirement:** the architecture's exact raw-byte signing boundary and mutually consistent Convex/n8n contract; Agent C's HMAC and boundary review requirements.

**Smallest fix:** Reject any request containing `Content-Encoding` before reading or hashing the body, matching the n8n boundary. Add route behavior tests for at least `identity`, `gzip`, and `br` that assert non-2xx responses and no side effects. State the no-content-encoding rule in the published contract.

## Contract and implementation assessment

### Convex signing and HTTP routes

- The canonical value is six UTF-8 lines with no final line feed.
- SHA-256 covers the exact `Request.arrayBuffer()` bytes.
- HMAC SHA-256 output and supplied signatures use strict lowercase hexadecimal.
- Signature grammar guarantees equal 32-byte digest lengths before the constant-time byte loop.
- Timestamp and event-ID header grammar is strict. Exactly 300 seconds is accepted and 301 is rejected in the fixed-time Convex test.
- Method, path, query, exact content type, envelope keys, version, timestamp/header equality, event-ID/header equality, route type, and route payload keys are validated.
- The fixed vector independently reproduced with OpenSSL: 117 bytes, the approved body hash, and the approved signature.
- The three HTTP routes are narrow internal-action boundaries with no Clerk fallback.

Finding 2 is the only material Convex HTTP-boundary defect found.

### Server authority and data minimization

- Loan mutations commit a stable outbound event in the same transaction before scheduling delivery.
- Creation targets the lender; approval, decline, and return target the borrower.
- Outbound payloads contain only loan ID, recipient profile ID, tool name, dates, and controlled status.
- Overdue scan responses contain only loan ID, borrower profile ID, tool name, and end date.
- Borrow and reminder write-backs do not accept an authoritative recipient, notification kind, status, tool name, or message.
- Convex reloads source events, loans, and tools and recomputes recipients and state.
- No public mutation or action exposes arbitrary event insertion or loan status updates.

No server-authority or data-minimization defect was found.

### Event identity and idempotency

- Source IDs are stable `borrow-event:<loanId>:<status>` values.
- Write-back IDs are literal `borrow-notification:<sourceEventId>` and `overdue-reminder:<loanId>:<reminderDate>` values.
- HTTP routes recompute the write-back ID after signed schema validation and reject alternates before database mutation.
- Both inbound mutations perform the successful-event lookup first.
- A prior success returns `duplicate: true` before mutable source or loan checks.
- Invalid first attempts insert neither notification nor processing event.
- Notification and successful inbound event insertions share one Convex transaction.
- Concurrent behavior tests produce one first success, safe duplicates, one notification, and one event.
- Return-after-reminder and state-change-after-borrow retries remain duplicate no-ops.

No idempotency order or retry-duplication defect was found.

### Outbound delivery and n8n workflows

- Convex serializes one compact JSON string, signs that string, and passes the same string to `fetch`.
- Convex uses the fixed webhook path and the same event ID across at most three scheduled attempts.
- n8n's Webhook 2.3 raw-body path and HTTP Request 4.5 raw-string path were verified in the pinned image.
- The borrow verifier checks no query, exact content type, no content encoding, strict headers, freshness, HMAC, UTF-8 round-trip, exact envelope and payload keys, valid dates, and type/status pairing before its HTTP side effect.
- Daily scan and reminder nodes create compact raw strings once and send those exact strings.
- Every Convex HTTP node has a 10-second timeout, `retryOnFail`, three total tries, one-second waits, and `stopWorkflow`. `neverError` and continue-on-fail are absent.
- The schedule is daily at 00:00 with workflow timezone UTC. The manual trigger joins the same idempotent daily path.
- Duplicate responses are successful no-ops. Terminal non-2xx responses fail the workflow and remain visible through execution status or service logs.

No unsafe schedule/manual path or unbounded retry defect was found.

## Independent command evidence

| Check | Result |
|---|---|
| Contract SHA-256 | PASS; exact approved hash. |
| Workflow and evidence JSON parsing | PASS; 3 files parsed. |
| `node n8n/tests/static-check.mjs` | PASS. |
| Independent OpenSSL fixed vector | PASS; exact 117-byte hash and HMAC. |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6 and exact image digest. |
| `docker compose config --quiet` with placeholders | PASS. |
| Raw evidence byte/hash/final-newline check | PASS; all 5 committed captures matched. |
| `npm ci` | PASS; 513 installed, 514 audited, 0 vulnerabilities. |
| `npm run lint` | PASS. |
| `npm run typecheck` | PASS under strict TypeScript. |
| `npm test` | PASS; 3 files and 32 tests. |
| `npx vitest run tests/automation.test.ts` | PASS; 12 tests. |
| `npm run build` | PASS; nine routes and proxy compiled. |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities. |
| Exact `bash n8n/tests/run-docker-integration.sh` | **FAIL**, exit 1 at future freshness case after fresh import/publish and daily executions. |
| Timing-adjusted diagnostic archive run | PASS with future offset 302; diagnostic only, not acceptance evidence for 301. |
| Temporary Convex content-encoding probe | PASS as a probe; `identity`, `gzip`, and `br` were all accepted with status 200, exposing Finding 2. |
| Tracked/history secret-pattern scans | PASS; no embedded real credential. Dynamic test-env construction and placeholders were inspected manually. |
| Workflow export credential/literal scan | PASS; only `$env.AUTOMATION_SHARED_SECRET` and `$env.CONVEX_AUTOMATION_BASE_URL` references. |
| Post-approval contract/backend drift check | PASS; no drift after `2b6c90a`. |
| `git diff --check 8da56c4^..dc3a452` | PASS. |

## Evidence, secrets, image, and cleanup

The committed evidence summary names the mock target and explicitly sets live Convex, Clerk, and production claims to false. README and both handoffs also withhold live integration claims. No misleading live claim was found.

All five sanitized raw captures match their committed byte counts and SHA-256 hashes and have no final newline. They contain fixture data only. Workflow exports contain no credential object or concrete secret/base URL. Compose uses required environment substitutions. The public `lendloop-test-secret` appears only in fixed-vector evidence and tests.

The exact failed harness and the diagnostic run both removed their n8n containers, isolated volume, network, and mock listener. The failed run left ignored `.tmp` evidence and its generated test-secret env file as designed by the script; the Reviewer removed that scratch after inspection. Final checks found no LendLoop test service, volume, network, listener, or scratch secret file.

The image is pinned as n8n `3.5.6` with digest `sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03`. Docker independently reported the expected version and repository digest.

## Limits

- Workflow execution targeted `n8n/tests/mock-convex.mjs`, not a hosted or local live Convex HTTP deployment.
- No real Clerk session, user data, public tunnel, production deployment, or provider credential was used.
- The diagnostic 302-second run validates the paths after the flaky case but does not replace exact 301-second acceptance evidence.
- Convex concurrency evidence uses `convex-test` plus source-level transaction review, not concurrent calls to a hosted deployment.

## AI-slop scan

The runtime implementation is direct and proportional. I found no generic service layer, dead wrapper, copied provider integration, broad application `any`, swallowed required HTTP error, placeholder TODO, or fake live claim. Tests mostly exercise observable requests, stored effects, imported workflows, actual retries, and execution status rather than helper calls.

Two material test/boundary smells remain: the Docker freshness case labels a sender-created offset as receiver-observed 301 seconds, and the Convex boundary omits the content-encoding guard already present in n8n. These are Findings 1 and 2. No other material AI-slop was found.

`no-mistakes` remains unavailable and was not run.

## Phase 4 gate recommendation

**DO NOT PASS.** Return both findings to the Developer and n8n Builder. Re-run the exact fresh-volume harness and focused Convex boundary tests after fixes, then re-review all touched signing, workflow, harness, evidence, and contract paths.
