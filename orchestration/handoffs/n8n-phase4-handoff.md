PASS

# n8n Phase 5 verification-order remediation handoff

Date: 2026-12-10 UTC
Branch: `agent/n8n`
PM blocking decision: `50badefe7cc8f9b7783b4e899e3481f69feaeec9`
Fix commit: `7c2a83cadbc207665c9afd86cb98fd3f560c4e89`
Candidate contract review base: `f9d74e5ce96493596e56082cf0a89a63191ed2f1`
Candidate contract SHA-256: `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32`
Status: sole n8n boundary-order mismatch fixed; ready for PM reapproval

## Scope and preservation

This change addresses only the n8n verification-order blocker in `orchestration/handoffs/pm-phase5-contract-reapproval.md`. The candidate contract is byte-identical at the hash above. No Convex, contract, PM/Reviewer/QA report, acceptance checklist, task board, or application file was edited.

## Exported workflow fix

In `n8n/workflows/borrow-request-notification.json`, the actual exported `Verify Raw Event and Sign Write-back` Code node now executes this order:

1. request metadata, query, content type, and absent `Content-Encoding`;
2. strict timestamp, event-ID, and signature-header grammar;
3. inclusive ±300-second freshness;
4. local `$env.AUTOMATION_SHARED_SECRET` presence;
5. `getBinaryDataBuffer(0, 'data')`;
6. exact inclusive 1–65,536-byte validation;
7. raw-byte SHA-256, HMAC, decoded constant-time comparison;
8. UTF-8 envelope, payload, event pairing, derived ID, and signed write-back.

The relative source offsets are:

| Boundary | Offset |
|---|---:|
| final strict header grammar check | 1638 |
| freshness | 1903 |
| configuration | 1968 |
| raw-body read | 2157 |
| 65,536-byte limit | 2287 |
| raw-body hash | 2338 |

The workflow diff only moves the existing two-line configuration check. The 65,536-byte ceiling, canonical string, HMAC, constant-time comparison, envelope/payload validation, event IDs, HTTP retries, and no-secret-in-item behavior are unchanged.

Borrow workflow SHA-256: `6ab07add3fb35ed7b49142d662aaef0576342a16e7fd9c704d1d6a0368f1a381`.

## Actual-exported-node regression

`n8n/tests/freshness-boundary.mjs` continues to load and execute the Code source directly from the exported workflow JSON. It now adds a missing-configuration case with:

- valid, fresh signing-header grammar;
- an empty environment provider;
- an independent raw-body accessor that increments a counter and throws `FAIL_IF_CALLED_RAW_BODY_SENTINEL` if invoked.

Result:

```text
rejectionCode=LENDLOOP_REJECTED:AUTOMATION_NOT_CONFIGURED
rawBodyReads=0
```

The test would fail both on an unexpected accessor call and on any rejection other than `AUTOMATION_NOT_CONFIGURED`.

The same actual exported source still accepts receiver-observed ±300 seconds and rejects ±301 seconds with zero rejected effects. Updated exported-source SHA-256: `5689da709ef98ee9a7c41a048cfa5b10d4f637b3a57fb8ed7d835024e7af6b44`.

## Static order guard

`n8n/tests/static-check.mjs` now locates these exact exported-source seams and requires strict increasing order:

```text
headers < freshness < configuration < body read < body limit < hash
```

It also requires the committed focused evidence to report `AUTOMATION_NOT_CONFIGURED`, the independent sentinel identity, and zero raw-body reads. Existing checks still enforce the exact 65,536 limit, direct local environment signing, narrow body/header output, no `_automationSecret`, exact HTTP fields, three bounded retries, and terminal stop behavior.

## Evidence identity

Committed evidence now truthfully identifies the unchanged Phase 5 candidate contract as pending PM reapproval rather than the superseded approved Phase 4 hash. It records:

- candidate review base and exact candidate hash;
- `approvalStatus: pending PM reapproval`;
- inclusive body bytes `[1, 65536]`;
- the shared verification order;
- updated exported-source identity and zero-read missing-configuration result.

Evidence paths:

- `n8n/evidence/freshness-boundary-summary.json`
- `n8n/evidence/phase4-integration-summary.json`
- `n8n/evidence/raw/**`

## Fresh-volume Docker result

Command:

```bash
LENDLOOP_UPDATE_COMMITTED_EVIDENCE=1 bash n8n/tests/run-docker-integration.sh
```

Result: exit `0`.

The final run created a new isolated volume, imported and published both exact exports under pinned n8n 3.5.6, and passed all existing paths:

- daily scan retry, reminder retry, duplicate, and terminal failure;
- borrow positive, duplicate, retry-success, and terminal non-2xx;
- bad signature, unsigned, safely past/future, malformed JSON, wrong type, extra payload, wrong path, query, and content-type rejection;
- stable event IDs, exact request bytes, and zero unintended rejection effects.

Generated-artifact scanning covered 67 files and found zero exact generated secrets, zero generated `v1=<64 lowercase hex>` signatures, and zero retained raw CLI outputs. Final counts were zero env files, transient CLI directories, containers, volumes, networks, and mock listeners.

## Verification results

| Check | Result |
|---|---|
| Candidate contract SHA-256 | PASS; exact unchanged candidate hash |
| Workflow/evidence JSON | PASS; 4/4 parsed |
| Five committed raw hashes | PASS; 5/5 matched |
| `node n8n/tests/static-check.mjs` | PASS; exact relative order and evidence linkage |
| `node n8n/tests/freshness-boundary.mjs` | PASS; missing config zero reads; exact ±300/±301 unchanged |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6 and pinned digest/source seams |
| Fresh-volume Docker integration | PASS; import 2, publish 2, full path suite |
| Generated-artifact scan | PASS; 67 files, secrets/signatures/raw CLI outputs 0 |
| `npm ci` | PASS; 513 packages installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 3 files, 35/35 tests |
| `npm run build` | PASS; nine routes |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| Tracked/history/non-ignored working-tree secret scans | PASS; 0 matches |
| Ownership and protected-path diff | PASS; no protected path changed |
| `git diff --check` | PASS |

## Claims withheld

- Docker execution targeted `n8n/tests/mock-convex.mjs`, not live Convex.
- No live Clerk session, hosted Convex-to-n8n request, public tunnel, provider credential, or production deployment was exercised.
- The candidate contract remains pending PM reapproval; this Builder handoff does not authorize Reviewer reliance or claim phase closure.

## PM reapproval request

Please confirm the candidate contract remains byte-identical at SHA-256 `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32`, inspect the exported-source order and zero-read sentinel evidence, and rerun:

```bash
node n8n/tests/static-check.mjs
node n8n/tests/freshness-boundary.mjs
bash n8n/tests/version-check.sh
bash n8n/tests/run-docker-integration.sh
```

Stop remains in effect until PM reapproves the exact candidate identity.
