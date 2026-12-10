# LendLoop n8n workflows

These exports implement the approved contract in [`orchestration/handoffs/developer-phase4-automation-contract.md`](../orchestration/handoffs/developer-phase4-automation-contract.md):

- `workflows/borrow-request-notification.json` verifies the signed Convex webhook and requests a server-derived mock notification.
- `workflows/daily-overdue-reminder.json` runs at 00:00 UTC, gets overdue loans, and requests one server-derived reminder per loan and UTC date.

They require no provider credential. Convex persists the in-app notification. The exports contain environment expressions only; they contain no base URL, shared-secret value, or credential payload.

## Pinned runtime

Docker Compose pins n8n `3.5.6` and image digest:

```text
sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03
```

The exported node versions were checked against that image: Webhook `2.3`, Code `2`, Set `3.5`, HTTP Request `4.5`, and Schedule Trigger `1.4`.

### Raw-body behavior in 3.5.6

Webhook `2.3` with **Raw Body** enabled exposes `req.rawBody` as binary data. The verification Code node obtains the exact buffer with `getBinaryDataBuffer(0, "data")`, hashes those bytes, decodes the supplied lowercase hex digest, and uses Node's `timingSafeEqual` on the two 32-byte values. It rejects content encoding because n8n decompresses encoded requests before exposing `req.rawBody`.

n8n's HTTP boundary parses `application/json` before starting the workflow. Therefore malformed JSON is rejected by n8n itself with HTTP 422 and no execution or side effect. For parseable JSON, the workflow verifies raw-byte HMAC and freshness before its own `JSON.parse` and before any Convex call. The behavior harness proves malformed, unsigned, stale, future, bad-signature, wrong-path, query, type, and payload requests produce no mock-Convex effect.

HTTP Request `4.5` is configured with body type **Raw**, `Content-Type: application/json`, and `body = {{ $json.rawBody }}`. The mock boundary captured the exact transmitted bytes and independently verified every outbound signature.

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

The pinned runtime does not pass `$env` directly into Code task runners. A Set node resolves only `AUTOMATION_SHARED_SECRET` immediately before each signing Code node; the Code node does not return the secret. Workflow settings disable saved success, error, and manual payload data. The URL remains an environment expression in each HTTP Request node. For a real production release, use per-direction secrets and an external secrets integration or reviewed custom signing node.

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

Convex posts to `/webhook/lendloop-borrow-request`. The workflow requires exact POST/path/no-query/content type, strict headers, inclusive ±300-second freshness, exact raw-byte HMAC, exact envelope keys, allowed event type/status pairing, and exact payload keys. Only then does it sign and send:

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

Every Convex HTTP node makes at most three attempts with one second between attempts. `neverError` and continue-on-fail are not enabled. A terminal non-2xx fails the workflow and webhook request. To avoid persisting incoming/outgoing signatures or the transient signing secret, execution payload saving is disabled. Inspect failures through the HTTP response, manual/CLI error status, and n8n service logs:

```bash
docker compose --env-file .env logs --since=15m n8n
```

## Verification

Static and image checks:

```bash
node n8n/tests/static-check.mjs
bash n8n/tests/version-check.sh
```

Full credential-free Docker integration:

```bash
bash n8n/tests/run-docker-integration.sh
```

The integration script creates random ephemeral test secrets, removes only its isolated Compose volume, imports and publishes both workflows, executes daily success/duplicate/retry/terminal paths, starts the production webhook, exercises positive and rejection cases, scans logs/database for secret or signature leakage, writes ignored detail under `.tmp/n8n-integration`, and shuts down all test services. It uses `n8n/tests/mock-convex.mjs`; it is not a live Convex, Clerk, or production-deployment test.

Sanitized results and selected exact fixture-byte captures are committed under [`evidence/`](evidence/).
