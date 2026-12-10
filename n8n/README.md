# LendLoop n8n workflows

These exports implement the [Phase 5 contract](../orchestration/handoffs/developer-phase4-automation-contract.md), exact SHA-256 `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32`, which PM reapproved at commit `75089d2`; see the [Phase 5 contract reapproval pass](../orchestration/handoffs/pm-phase5-contract-reapproval-pass.md):

- `workflows/borrow-request-notification.json` verifies the signed Convex webhook and requests a server-derived mock notification.
- `workflows/daily-overdue-reminder.json` runs at 00:00 UTC, gets overdue loans, and requests one server-derived reminder per loan and UTC date.

They require no provider credential. Convex persists the in-app notification. The exports contain environment expressions only; they contain no base URL, shared-secret value, or credential payload.

## Pinned runtime

Docker Compose pins n8n `3.5.6` and image digest:

```text
sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03
```

The exported node versions were checked against that image: Webhook `2.3`, Code `2`, HTTP Request `4.5`, and Schedule Trigger `1.4`.

### Raw-body behavior in 3.5.6

Webhook `2.3` with **Raw Body** enabled exposes `req.rawBody` as binary data. The verification Code node validates metadata and `Content-Encoding`, strict signing headers, inclusive ±300-second freshness, and `AUTOMATION_SHARED_SECRET` configuration before calling `getBinaryDataBuffer(0, "data")`. Missing configuration therefore rejects with `AUTOMATION_NOT_CONFIGURED` without a body read. It then accepts only 1 through 65,536 raw bytes inclusive, hashes those exact bytes, decodes the supplied lowercase hex digest, and uses Node's `timingSafeEqual` on the two 32-byte values. It rejects any `Content-Encoding` header because n8n decompresses encoded requests before exposing `req.rawBody`; the candidate Convex boundary enforces the same no-encoding and verification order.

n8n's HTTP boundary parses `application/json` before starting the workflow. Therefore malformed JSON is rejected by n8n itself with HTTP 422 and no execution or side effect. For parseable JSON, the workflow verifies raw-byte HMAC and freshness before its own `JSON.parse` and before any Convex call. The deterministic focused test executes the actual exported Code-node source at controlled receiver deltas of exactly ±300 and ±301 seconds. The Docker harness separately uses sender offsets of ±3600 seconds only as safely beyond-window network rejection evidence; it makes no receiver-observed boundary claim.

HTTP Request `4.5` is configured with body type **Raw**, `Content-Type: application/json`, and `body = {{ $json.body }}`. The signing Code nodes place the exact serialized request body in that field; the mock boundary captured the transmitted bytes and independently verified every outbound signature.

## Environment

Copy the root example and replace every placeholder in an ignored `.env` file:

```bash
cp .env.example .env
```

Required n8n values:

| Variable | Purpose |
|---|---|
| `AUTOMATION_SHARED_SECRET` | Same long random HMAC secret configured in the selected Convex backend. |
| `CONVEX_AUTOMATION_BASE_URL` | Convex HTTP action origin ending in `.convex.site`, with no route or trailing slash. |
| `N8N_ENCRYPTION_KEY` | Long random local n8n encryption key. Keep it stable for the volume. |
| `N8N_HOST`, `N8N_PORT`, `N8N_PROTOCOL` | Local n8n listener settings. |
| `N8N_EDITOR_BASE_URL` | Browser-facing editor origin. |
| `N8N_WEBHOOK_BASE_URL` | Origin Convex uses for `/webhook/lendloop-borrow-request`. |
| `GENERIC_TIMEZONE` | Keep `UTC` to match reminder-date derivation. |

Each signing Code node reads `$env.AUTOMATION_SHARED_SECRET` locally. The task-runner source check confirms that n8n 3.5.6 detects `$env` usage and requests the environment provider state. No workflow item receives `_automationSecret` or any other secret field. A signing node returns only the exact raw request body and three required HTTP headers; it never returns the secret. Workflow settings disable saved success, error, and manual payload data. The URL remains an environment expression in each HTTP Request node. For a real production release, use per-direction secrets and an external secrets integration or reviewed custom signing node.

## Start and import

Start n8n with the pinned image:

```bash
docker compose --env-file .env up -d n8n
docker compose --env-file .env ps
```

Open `N8N_EDITOR_BASE_URL`, finish the local owner setup, import both files, and publish both workflows. No credential assignment is needed.

For a fresh local CLI import:

```bash
docker compose --env-file .env run --rm n8n \
  import:workflow --separate --input=/workflows
docker compose --env-file .env run --rm n8n \
  publish:workflow --id=f0c7f4a8-295b-45d0-b0fd-0e8ccf786e3c
docker compose --env-file .env run --rm n8n \
  publish:workflow --id=5a34d8bf-3eb9-461a-ac34-9d04fca7caf0
docker compose --env-file .env run --rm n8n list:workflow --active=true
```

n8n 3.5.6 intentionally imports regular-mode workflows inactive; publishing is a separate command. Do not use `--activeState=fromJson` in regular mode because this version rejects that flag outside queue or multi-main mode.

## Convex connection

Set the same secret and the reviewer-reachable n8n origin in the selected Convex deployment:

```bash
npx convex env set AUTOMATION_SHARED_SECRET <same-secret>
npx convex env set N8N_WEBHOOK_BASE_URL <reviewer-reachable-n8n-origin>
```

A hosted Convex deployment cannot call host `localhost`. Use a reviewer-controlled HTTPS tunnel or reachable n8n host when exercising the live integration. Do not commit the tunnel URL or secret.

## Operation

### Borrow notification

Convex posts to `/webhook/lendloop-borrow-request`. The workflow requires exact POST/path/no-query/content type, absence of `Content-Encoding`, strict headers, inclusive ±300-second freshness, exact raw-byte HMAC, exact envelope keys, allowed event type/status pairing, and exact payload keys. Only then does it sign and send:

```text
POST /automation/borrow-notifications
```

Its stable ID is `borrow-notification:<sourceEventId>`. HTTP 200 with either duplicate value is success.

### Daily reminder

The published schedule runs `0 0 * * *` in UTC. The Manual Test Trigger executes the same path from the editor. The workflow signs the scan, validates the exact minimized loan projection, discards recipient and display fields before write-back, and signs one request per loan:

```text
POST /automation/overdue-loans
POST /automation/overdue-reminders
```

IDs are `overdue-scan:<UTC-date>` and `overdue-reminder:<loanId>:<UTC-date>`.

### Retries and visible errors

Every Convex HTTP node makes at most three attempts with one second between attempts. `neverError` and continue-on-fail are not enabled. A terminal non-2xx fails the workflow and webhook request. Execution payload saving is disabled. The integration harness captures CLI raw output only in a trap-protected transient directory, reduces it immediately to exit code/status, and deletes the raw output before any assertion. Terminal failure remains visible through that narrow status artifact, SQLite status rows, HTTP status, and n8n service logs without retaining signatures or secrets. Inspect local service failures with:

```bash
docker compose --env-file .env logs --since=15m n8n
```

## Verification

Static, exact focused boundary, and image checks:

```bash
node n8n/tests/static-check.mjs
node n8n/tests/freshness-boundary.mjs
bash n8n/tests/version-check.sh
```

`freshness-boundary.mjs` loads `n8n/workflows/borrow-request-notification.json`, extracts `Verify Raw Event and Sign Write-back`, executes that exported source with a fixed verifier clock and valid exact raw bytes/HMAC, and proves receiver-observed ±300 acceptance plus ±301 rejection. Both stale cases record zero downstream effects. It also executes the exported source with valid fresh header grammar, missing configuration, and an independent fail-if-called raw-body accessor; the expected `AUTOMATION_NOT_CONFIGURED` rejection records zero body reads.

Full credential-free Docker integration:

```bash
bash n8n/tests/run-docker-integration.sh
```

The integration script creates random ephemeral test secrets, recreates only its isolated Compose volume, imports and publishes both workflows, executes daily success/duplicate/retry/terminal paths, starts the production webhook, and exercises positive and rejection cases. It scans the exact generated secret and `v1=<64 lowercase hex>` pattern across every generated log, evidence, output, raw capture, status file, and SQLite artifact; the active ignored env file is the sole temporary exclusion. An EXIT trap removes that env file and the transient CLI-output directory on success or failure and asserts no residue. Clean detail remains ignored under `.tmp/n8n-integration`; raw CLI output is never retained. The harness also verifies container/volume/network/listener cleanup. Its past/future network requests use sender offsets of -3600 and +3600 seconds so scheduling cannot age the future case into the acceptance window. Those requests prove beyond-window rejection and zero unintended effects, not the exact 301-second receiver boundary. The harness uses `n8n/tests/mock-convex.mjs`; it is not a live Convex, Clerk, or production-deployment test.

Sanitized results, deterministic focused evidence, and selected exact fixture-byte captures are committed under [`evidence/`](evidence/). Regeneration is explicit:

```bash
LENDLOOP_UPDATE_COMMITTED_EVIDENCE=1 bash n8n/tests/run-docker-integration.sh
```
