PASS

# n8n Phase 4 focused remediation handoff

Date: 2026-12-10
Branch: `agent/n8n`
Original implementation commit: `82ec0d1f4937cd9ce927546af03c0d27b976dcfd`
Focused finding-1 remediation commit: `f866742e29ece365ea35378c5cd8cecad632a9f6`
PM reapproval base: `5425adc77646cd9bedac476776fdc73c1504e6b4`
Revised contract SHA-256: `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6`
Status: Reviewer finding 1 remediation complete; ready for focused independent re-review

## Scope and preservation

This change addresses only the timing-dependent freshness evidence in finding 1 of `docs/reviews/phase4-automation-review.md`. The Reviewer report remains byte-for-byte unedited. The revised contract adds the PM-approved no-`Content-Encoding` rule; no route, canonical string, payload, event-ID, retry, or freshness behavior changed.

Changed ownership paths are limited to `n8n/**`, this handoff, and the append-only audit. No Convex, contract, Reviewer report, checklist, or task-board file was edited by the n8n Builder.

## Focused fix

### Deterministic exact boundary evidence

`n8n/tests/freshness-boundary.mjs` reads `n8n/workflows/borrow-request-notification.json`, selects the exported Code node named `Verify Raw Event and Sign Write-back`, and executes that exact source. It does not copy the verifier into a helper.

The test injects a controlled `Date.now()` of Unix second `1735689600`, exact raw UTF-8 envelope bytes, valid route-bound HMAC-SHA256 headers, the actual Node crypto primitives, and the workflow binary-data helper boundary. A downstream effect stub runs only when the exported node returns an output.

| Receiver-observed delta | Result | Downstream effects |
|---:|---|---:|
| +300 seconds (past) | accepted | 1 |
| -300 seconds (future) | accepted | 1 |
| +301 seconds (past) | `LENDLOOP_REJECTED:STALE_TIMESTAMP` | 0 |
| -301 seconds (future) | `LENDLOOP_REJECTED:STALE_TIMESTAMP` | 0 |

The extracted exported-node source SHA-256 is `b0652b937908450b24e1e7f3aa0e9f9f4f853b01266bc86eb6239399808c0259`. Static checks recompute that hash from the workflow JSON and require it to equal the focused evidence.

Evidence: `n8n/evidence/freshness-boundary-summary.json`.

### Truthful Docker network evidence

The Docker cases no longer claim an exact receiver-observed 301-second delta. They send timestamps with explicit sender offsets:

- past beyond window: `-3600` seconds;
- future beyond window: `+3600` seconds.

Both returned HTTP 500 from the webhook workflow. The report labels these values only as sender offsets and sets `receiverObservedOffsetClaimed: false`. The mock received no write-back for either event. The final borrow effect set contains only the expected positive event and retry-success event, proving zero unintended past or future effect.

Exact ±300/±301 behavior comes only from the controlled exported-node test. Docker proves the real imported workflow rejects safely beyond-window network requests without effects.

## Revised contract alignment

The current contract hash was reproduced as:

```text
23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6
```

The borrow workflow already rejects any `Content-Encoding` header before raw-body access, hash, parse, or effect. The revised Convex contract now applies the same rule to all signed routes and returns `CONTENT_ENCODING_NOT_ALLOWED`. n8n setup documentation and sanitized evidence identify this revised rule and no longer reference the superseded contract hash.

All other signing behavior remains unchanged: exact POST/path/no-query/content type, strict three-header grammar, inclusive ±300 seconds, raw-byte SHA-256, six-line canonical UTF-8 string without final newline, decoded constant-time HMAC comparison, exact envelope/type/payload keys, stable derived IDs, and no side effect before verification.

## Fresh-volume Docker result

Regeneration command:

```bash
LENDLOOP_UPDATE_COMMITTED_EVIDENCE=1 bash n8n/tests/run-docker-integration.sh
```

Result: exit `0`.

The command:

1. generated random ephemeral test secrets;
2. ran revised static checks and the focused exported-node boundary test;
3. verified n8n `3.5.6` and pinned image digest;
4. created a new isolated Compose volume;
5. imported two workflows and published both;
6. ran daily success, duplicate, retry, and terminal-error paths;
7. started the production webhook and waited for registration;
8. ran positive, duplicate, rejection, retry, and terminal borrow cases;
9. captured exact raw request bytes at the mock boundary;
10. scanned logs and SQLite data for secrets and signatures;
11. removed the test container, volume, network, and mock listener;
12. regenerated sanitized committed evidence from that passing run.

Final cleanup counts were zero containers, zero volumes, zero networks, and zero listeners for the isolated test project.

### Borrow webhook network cases

| Case | HTTP | Mock effect |
|---|---:|---|
| valid first request | 200 | one expected effect |
| identical duplicate | 200 | no additional effect |
| bad signature | 500 | none |
| sender timestamp -3600 seconds | 500 | none |
| sender timestamp +3600 seconds | 500 | none |
| unsigned | 500 | none |
| malformed JSON | 422 | none; n8n parser rejection |
| bad type | 500 | none |
| extra payload field | 500 | none |
| wrong path | 404 | none |
| query string | 500 | none |
| non-exact content type | 500 | none |
| two mock 503s then success | 200 | three same-ID attempts, one effect |
| three mock 503s | 500 | terminal failure, no effect |

The mock received eight borrow write-back attempts: first, duplicate, three retry-success attempts, and three terminal-failure attempts. Every received outbound signature verified against the captured exact bytes. Neither beyond-window event reached the mock.

### Daily workflow

- First execution: exit `0`; one scan retry and two reminder retries before one effect.
- Duplicate execution: exit `0`; no additional effect.
- Terminal reminder execution: exit `1`; three bounded same-ID attempts.
- SQLite summary: two success rows and one error row.
- Final effect: exactly `overdue-reminder:loan-overdue-1:2026-12-10`.

## Evidence

- `n8n/evidence/freshness-boundary-summary.json`: deterministic receiver-observed ±300/±301 results from the actual exported verifier source.
- `n8n/evidence/phase4-integration-summary.json`: revised contract identity, fresh import/publish, Docker beyond-window cases, zero unintended effects, retries, terminal paths, visibility, cleanup, and withheld live claims.
- `n8n/evidence/raw/**`: five regenerated exact fixture-body captures with byte counts and SHA-256 hashes. All have no final newline.
- Ignored `.tmp/n8n-integration/**`: detailed test-only logs, SQLite copy, all mock captures, and generated ephemeral environment values. It is intentionally not committed.

## Error handling and secret boundary

Every Convex HTTP node retains `retryOnFail=true`, `maxTries=3`, one-second waits, and `stopWorkflow`; `neverError` and continue-on-fail remain absent. Terminal non-2xx responses fail visibly through webhook status, CLI/manual status, and n8n service logs.

Workflow payload saving remains disabled. Final scans found no generated test secret in n8n logs or SQLite execution data, no `v1=<digest>` signature in n8n logs, no concrete secret/base URL in workflow JSON, and no exported credential object.

## Verification commands

| Command/check | Result |
|---|---|
| Contract SHA-256 | PASS; exact revised hash |
| `node n8n/tests/static-check.mjs` | PASS; revised contract, actual-source linkage, focused results, Docker labels, zero effects, cleanup |
| `node n8n/tests/freshness-boundary.mjs` | PASS; exact ±300 accepted, exact ±301 rejected, rejected effects 0 |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6 and exact image digest/source seams |
| `LENDLOOP_UPDATE_COMMITTED_EVIDENCE=1 bash n8n/tests/run-docker-integration.sh` | PASS; fresh volume, all required paths, evidence regenerated, cleanup verified |
| Workflow/evidence JSON parse and raw hashes | PASS; two exports parsed, five captures matched |
| `npm ci` | PASS; 513 packages installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 3 files, 33/33 tests |
| `npm run build` | PASS; nine routes |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| Workflow credential/forbidden-literal scan | PASS; zero matches |
| Tracked/history high-confidence secret scans | PASS; zero matches |
| `git diff --check` | PASS |

## Claims withheld

- Docker execution targeted `n8n/tests/mock-convex.mjs`, not live Convex.
- No real Clerk session, user data, hosted Convex route, public tunnel, provider credential, or production deployment was exercised.
- Focused exact-boundary evidence executes the exported n8n Code-node source in a controlled Node harness; it is not a live webhook request.
- Docker sender offsets are not represented as receiver-observed exact boundary values.
- The original failed Reviewer report remains preserved as historical evidence.

## Reviewer re-review request

Please re-run:

```bash
node n8n/tests/static-check.mjs
node n8n/tests/freshness-boundary.mjs
bash n8n/tests/version-check.sh
bash n8n/tests/run-docker-integration.sh
```

Compare `n8n/evidence/freshness-boundary-summary.json` to the exported Code-node source hash and verify that Docker evidence labels ±3600 only as sender offsets, records no receiver-observed 301 claim, and produces no beyond-window write-back effect. Do not treat mock evidence as live Convex evidence.
