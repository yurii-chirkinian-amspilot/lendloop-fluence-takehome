PASS

# n8n Phase 4 QA-4-01 remediation handoff

Date: 2026-12-10 UTC
Branch: `agent/n8n`
QA report commit/remediation base: `ba55cfcd675ceca50dfe897e8e370017bc006b47`
QA-tested implementation head: `bdee29df00de1b63b4878aa52a465d34dab652f8`
Fix commit: `cbfb647968c898f892d45f8f25d031a48535f952`
PM-reapproved contract SHA-256: `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6`
Status: QA-4-01 remediation complete; ready for focused QA retest

## Scope and preservation

This change addresses only `QA-4-01` in `docs/qa-test-report.md`: secret/signature-bearing workflow item data and raw n8n CLI output retained by the integration harness. The original QA `ISSUES` report and prior Reviewer report remain unchanged. No Convex, approved contract, acceptance checklist, task-board, application, or Reviewer/QA-owned file was edited.

## Workflow data-boundary fix

The exported workflows no longer contain any `_automationSecret` field or Set node that copies a secret into workflow item data:

- Borrow workflow: 4 nodes reduced to 3.
- Daily workflow: 9 nodes reduced to 7.
- All three signing Code nodes read `$env.AUTOMATION_SHARED_SECRET` locally.
- Each signing node returns only `body` plus the exact three downstream headers: timestamp, event ID, and HMAC signature.
- There is no secret output and no separate `signature`, `timestamp`, `eventId`, or `rawBody` helper field.
- HTTP Request nodes consume the exact body/header object directly.
- Workflow success, error, manual, and progress payload persistence remains disabled.

`n8n/tests/version-check.sh` verifies the pinned n8n 3.5.6 task-runner parser detects `$env` and requests environment provider state. The fresh-volume Docker run proves all three direct environment reads work in the actual imported exports.

Static checks fail if a workflow contains `_automationSecret`, any Set node, an input-sourced signing secret, a non-local signing secret, or HTTP nodes not wired to the narrow body/header output.

Workflow hashes after the fix:

| Export | SHA-256 |
|---|---|
| `n8n/workflows/borrow-request-notification.json` | `677689b44bcd09ca14c78237f889f03418196422d3aef8416b407c7b495429bd` |
| `n8n/workflows/daily-overdue-reminder.json` | `9611f3680ea17d199798683532eb55b159c83dc2bcd018ae1e7619664d565256` |

## Harness evidence-boundary fix

`n8n/tests/run-docker-integration.sh` no longer writes raw `n8n execute --rawOutput` into evidence files.

For each daily execution it now:

1. captures raw CLI output only in a randomized trap-protected transient directory;
2. derives only exit code and `success`/`error` status;
3. deletes the raw file before any assertion;
4. writes a narrow status artifact with `rawCliOutputRetained: false`.

On success or failure, the EXIT trap removes the generated env file and transient CLI directory, unsets runtime secret variables, tears down isolated Docker resources and the mock listener, and fails if any residue remains.

Before removing the active env file, the harness scans every generated file under `.tmp` and committed sanitized evidence, including logs, summaries, raw request bodies, status outputs, and SQLite. The active env file is the sole exclusion. It searches without printing values for:

- the exact generated automation secret;
- the exact generated n8n encryption key;
- `v1=` followed by 64 lowercase hexadecimal characters.

The passing run scanned 67 generated files and found zero exact secrets, zero signatures, and zero retained raw CLI outputs. After the EXIT trap there were zero env files, transient CLI directories, containers, volumes, networks, or mock listeners.

## Visible terminal failures without leakage

Terminal evidence remains available through narrow artifacts rather than raw execution payloads:

- daily terminal CLI exit code: `1`;
- daily terminal status: `error`;
- SQLite: two daily `success` rows and one daily `error` row;
- n8n service log: terminal reminder marker and webhook terminal-failure marker;
- webhook terminal case: HTTP 500;
- committed sanitized summary: `n8n/evidence/phase4-integration-summary.json`.

SQLite `execution_data` remained empty. Service logs, SQLite, all other generated detail, and committed evidence contained neither generated secret nor generated HMAC signature.

## Fresh-volume Docker result

Command:

```bash
LENDLOOP_UPDATE_COMMITTED_EVIDENCE=1 bash n8n/tests/run-docker-integration.sh
```

Result: exit `0`.

The final run used a new isolated volume, imported and published both exact exports under n8n 3.5.6, and passed:

- daily scan retry, reminder retry, duplicate, and terminal failure;
- borrow positive and duplicate;
- bad signature, unsigned, safely past/future, malformed JSON, wrong type, extra payload field, wrong path, query, and content-type rejection;
- borrow retry-success and terminal non-2xx;
- stable event IDs and exact request bytes;
- zero unintended rejected-request effects;
- complete generated-artifact and cleanup assertions.

The network freshness cases remain safely beyond-window sender offsets of -3600/+3600 seconds. Exact receiver-observed ±300/±301 behavior remains proven by the controlled actual-exported-node test. Its updated source SHA-256 is `c82a9e7bfb35d194e7c75045d2fb3d5d072f51c6b7d15dc236c1867b276eda80`.

## Verification results

| Check | Result |
|---|---|
| `node n8n/tests/static-check.mjs` | PASS; direct local env signing, forbidden item field absent, narrow body/header output |
| `node n8n/tests/freshness-boundary.mjs` | PASS; actual exported source, exact ±300 accepted and ±301 rejected, rejected effects 0 |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6, pinned digest, raw-body/HTTP/task-runner env seams |
| Fresh-volume Docker integration | PASS; full positive/duplicate/retry/terminal suite and evidence regeneration |
| Generated-artifact scan | PASS; 67 files, exact secrets 0, generated signatures 0, raw CLI outputs 0 |
| Workflow forbidden-field/export scan | PASS; `_automationSecret`, credentials, concrete secret/base URL matches 0 |
| Workflow/evidence JSON and five raw hashes | PASS |
| `npm ci` | PASS; 513 packages installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 3 files, 33/33 tests |
| `npm run build` | PASS; nine routes |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| Tracked, history, and non-ignored working-tree high-confidence secret scans | PASS; 0 matches |
| `git diff --check` | PASS |
| Final isolated resources/residue | PASS; all counts 0 |

## Evidence

- `n8n/evidence/phase4-integration-summary.json`: sanitized fresh-run statuses, retry/terminal behavior, secret boundary, cleanup, and withheld claims.
- `n8n/evidence/freshness-boundary-summary.json`: updated actual-exported-node source identity and deterministic boundary results.
- `n8n/evidence/raw/**`: five regenerated exact body captures with byte counts and SHA-256 hashes; no headers or signatures.
- `.tmp/n8n-integration/**`: ignored clean detail for local inspection. It contains no raw CLI output, generated secret, or generated signature.

## Claims withheld

- Docker execution targeted `n8n/tests/mock-convex.mjs`, not live Convex.
- No live Clerk session, hosted Convex-to-n8n call, public tunnel, provider credential, or production deployment was exercised.
- The original QA `ISSUES` report remains historical evidence; this handoff does not claim QA closure.

## Focused QA retest

Please run:

```bash
node n8n/tests/static-check.mjs
node n8n/tests/freshness-boundary.mjs
bash n8n/tests/version-check.sh
bash n8n/tests/run-docker-integration.sh
```

Then independently verify:

1. neither workflow export contains `_automationSecret` or a secret-loading Set node;
2. each signing Code node reads `$env.AUTOMATION_SHARED_SECRET` locally and returns only exact body/headers;
3. no raw daily CLI output file exists;
4. terminal exit/error evidence remains visible;
5. every generated artifact contains neither the exact active test secret nor a generated `v1=<64 lowercase hex>` signature;
6. the env file, transient CLI directory, Docker resources, and mock listener are absent after the command.

Do not treat the mock-boundary evidence as live Convex evidence.
