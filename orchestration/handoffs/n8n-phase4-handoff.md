PASS

# n8n Phase 4 handoff

Date: 2026-12-10
Branch: `agent/n8n`
Implementation commit: `82ec0d1f4937cd9ce927546af03c0d27b976dcfd`
Approved contract: `2b6c90a508c7c780cc5be2251fc8999bc834fe15`
Contract SHA-256: `08b3c4091b400918ad736f0c4f3a874b0d430ef9179e692ddbf3d2c348bcf0b3`
Status: ready for independent Reviewer comparison; full Phase 4 gate remains outside Builder ownership

## Delivered

- `n8n/workflows/borrow-request-notification.json`
- `n8n/workflows/daily-overdue-reminder.json`
- `docker-compose.yml`
- `n8n/README.md`
- `n8n/tests/static-check.mjs`
- `n8n/tests/version-check.sh`
- `n8n/tests/run-docker-integration.sh`
- `n8n/tests/mock-convex.mjs`
- `n8n/tests/borrow-cases.mjs`
- `n8n/evidence/phase4-integration-summary.json`
- selected exact fixture-byte captures under `n8n/evidence/raw/**`

No Convex, application, contract, checklist, or task-board file changed.

## Runtime identity and node fields

- n8n version: `3.5.6`.
- Image: `docker.n8n.io/n8nio/n8n:3.5.6`.
- Manifest/image digest: `sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03`.
- Compose pins both tag and digest.
- Exported versions checked in the image: Webhook `2.3`, Code `2`, Set `3.5`, HTTP Request `4.5`, Schedule Trigger `1.4`.

`bash n8n/tests/version-check.sh` ran the pinned image, returned `3.5.6`, matched the repository digest, and asserted the installed Webhook raw-body and HTTP Request raw-string implementation seams.

## Raw-body and signing result

Webhook `2.3` with `options.rawBody=true` exposes `req.rawBody` as binary data. The workflow reads the exact buffer through `getBinaryDataBuffer(0, "data")`, computes its SHA-256, builds the exact six-line canonical string without a trailing newline, and compares decoded 32-byte HMAC digests with `timingSafeEqual` after strict lowercase-header grammar validation.

The borrow workflow enforces exact POST/path/no query/content type, rejects content encoding, applies inclusive `abs(now - timestamp) <= 300`, verifies HMAC before its own JSON parse, and then enforces exact envelope/type/payload keys and type/status pairing before any HTTP side effect. n8n 3.5.6 itself parses `application/json` before workflow dispatch; malformed JSON therefore returns HTTP 422 before an execution or effect. This runtime behavior is documented rather than represented as workflow-level parsing.

Outbound Code nodes create compact JSON once. HTTP Request `4.5` sends that same string with raw body mode and exact `application/json`. The mock boundary independently verified every captured outbound signature against the exact received bytes. Retry attempts preserved stable event IDs and, within one node execution, identical body bytes.

## Fresh import and execution evidence

Command:

```bash
bash n8n/tests/run-docker-integration.sh
```

Final result: exit `0`. The script generated random ephemeral secrets, created a new isolated Compose volume, imported two workflows, published both, executed all paths, copied sanitized evidence, and removed its services and volume.

n8n 3.5.6 regular mode rejects `import:workflow --activeState=fromJson`; the tested and documented sequence is import inactive, then `publish:workflow --id=...`. Final fresh-volume counts were two imported and two published workflows.

### Borrow webhook

| Case | HTTP result | Effect result |
|---|---:|---|
| valid first request | 200 | one `borrow-notification:borrow-event:loan-fixture-1:pending` effect |
| identical duplicate | 200 | no additional effect |
| bad signature | 500 | none |
| stale by 301 seconds | 500 | none |
| future by 301 seconds | 500 | none |
| unsigned | 500 | none |
| malformed JSON | 422 | none; n8n parser rejection |
| bad type | 500 | none |
| extra payload key | 500 | none |
| wrong path | 404 | none |
| query string | 500 | none |
| non-exact content type | 500 | none |
| two mock 503s, then success | 200 | three same-ID attempts, one effect |
| three mock 503s | 500 | failed workflow/webhook, no effect |

After every rejection and retry case, the mock held only the two expected successful effect IDs. It received eight borrow write-back attempts: first, duplicate, three retry-success attempts, and three terminal-failure attempts. Every received signature independently verified.

### Daily overdue workflow

- First manual execution: exit `0`; scan retried once after mock 503; reminder retried twice after mock 503 and then created one effect.
- Duplicate execution: exit `0`; same daily reminder ID returned duplicate and created no additional effect.
- Terminal reminder execution: exit `1`; three bounded same-ID attempts ended in a visible HTTP node error.
- SQLite execution summary: two `success` rows and one `error` row for the daily workflow.
- Final reminder effects: exactly `overdue-reminder:loan-overdue-1:2026-12-10`.

The production schedule is `0 0 * * *` with workflow timezone UTC. The Manual Test Trigger joins the same scan/reminder path.

## Error visibility and retention

All Convex HTTP nodes use `retryOnFail=true`, `maxTries=3`, one-second waits, default non-2xx failure, and `stopWorkflow`. Neither `neverError` nor continue-on-fail is enabled.

Workflow payload saving is disabled so inbound/outbound signatures and the transient environment-resolved signing secret are not retained. Terminal webhook failures return non-2xx and are visible in `docker compose logs n8n`; terminal manual/CLI runs return exit 1 and an n8n error status. The final evidence scan found the test secret absent from n8n logs and SQLite execution data, and found no `v1=<digest>` signature in n8n logs.

## Exact-byte evidence

`n8n/evidence/phase4-integration-summary.json` records byte counts and SHA-256 hashes. Five selected raw fixture captures were committed without a final newline:

- positive borrow input;
- malformed borrow input;
- overdue scan output;
- overdue reminder write-back;
- borrow notification write-back.

The ignored detailed run under `.tmp/n8n-integration` contained all 19 mock-boundary request captures, all borrow case inputs, command output, n8n logs, and the temporary SQLite database. It contained ephemeral generated secrets and is intentionally not committed.

## Repository gates

| Command/check | Result |
|---|---|
| `node n8n/tests/static-check.mjs` | PASS; contract hash, fixed vector, JSON/node fields, raw-body checks, stable IDs, retry/error settings |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6 and exact digest/source seams |
| `bash n8n/tests/run-docker-integration.sh` | PASS; fresh import/publish plus positive, rejection, duplicate, retry, and terminal paths |
| `npm ci` | PASS; 513 packages added, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 3 files, 32/32 tests |
| `npm run build` | PASS; nine App Router routes |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| `docker compose config --quiet` with placeholders | PASS |
| workflow JSON parse | PASS; 2/2 |
| workflow forbidden-literal/credential scan | PASS; zero matches |
| selected raw-capture hash check | PASS; 5/5 |
| `git diff --check` | PASS |

The first full integration rerun observed a startup race: `/healthz` became healthy immediately before published webhooks registered, producing a transient 404. The harness now waits for webhook registration after health; the clean fresh-volume rerun passed. An initial repository lint also traversed ignored copied n8n image sources under `.tmp`; those scratch files were removed and the clean repository lint passed. Neither issue changed product code or contract behavior.

## Secrets audit

- No credential object is exported.
- Workflow JSON has no shared-secret or base-URL value.
- Workflow JSON references only `$env.AUTOMATION_SHARED_SECRET` and `$env.CONVEX_AUTOMATION_BASE_URL`.
- `.env.example` contains placeholders only.
- Detailed test environment files remain ignored under `.tmp` and were not staged.
- Workflow and credential-pattern scans returned zero actionable matches.

## Limits and claims withheld

- The integration target was `n8n/tests/mock-convex.mjs`, not a live Convex deployment.
- No Clerk session, hosted Convex route, real user data, public tunnel, production n8n deployment, or provider credential was exercised.
- Malformed JSON rejection is n8n's version-specific pre-workflow HTTP 422 path; all parseable signed-envelope validation runs in the workflow.
- Local HTTP is for review only. Production needs TLS, per-direction rotating secrets, an external secrets facility or reviewed custom signer, network restrictions, backups, monitoring, and production retention policy.
- The optional recent-automation activity UI remains omitted and is not a workflow requirement.

## Reviewer request

Independently compare both exports against the approved contract and captured evidence, especially exact raw-byte access, strict freshness/header/schema handling, type/status pairing, derived IDs, environment-only values, raw HTTP body fields, bounded retries, non-2xx behavior, and no-effect rejection paths. Do not treat the mock harness as live Convex evidence.
