# LendLoop architecture

## Purpose

This contract lets the application Developer and n8n Builder implement their sides independently. The source of truth is `docs/master-brief.md`, section 1. Product behavior and permissions are in `docs/PRD.md`.

## Chosen shape

The architecture pass compared two shapes:

1. A generic automation endpoint, separate request and loan records, and client-composed projections.
2. Narrow automation endpoints, one request record through its loan lifecycle, and server-composed projections.

LendLoop uses the second shape. Narrow endpoints give each untrusted input one schema. One lifecycle record avoids synchronization between a request and a loan. Convex owns every projection that depends on identity, role, ownership, state, or availability.

A generic repository layer, custom queue, and provider interface were rejected. They add no acceptance behavior.

## Component and state ownership

| Component | Owns | Does not own |
|---|---|---|
| Next.js App Router | Routes, server/client rendering, forms, display state, category-filter selection, and calling typed Convex functions | Identity truth, role, ownership, availability, transitions, automation trust, or idempotency |
| Clerk | Authentication, session, and stable user subject | LendLoop role, trusted-lender status, tool ownership, or loan status |
| Convex | Profiles, roles, trusted flag, tools, ownership, loan lifecycle, availability, notifications, automation-event state, authorization, signed HTTP endpoints, and public/private projections | n8n schedules or n8n execution history |
| n8n borrow workflow | Verify a Convex-signed event, request notification persistence through a signed Convex write-back, retries, and visible execution errors | Loan state, recipient authority, public data, or final idempotency decision |
| n8n daily workflow | Daily UTC schedule, signed overdue query, one signed reminder write-back per result, retries, and visible execution errors | Deciding whether a loan is overdue, who the borrower is, or whether a write-back is a duplicate |

Clerk proves who the caller is. Convex profiles keyed by Clerk subject own the application role and trusted-lender flag. New profiles default to `user`. Demo admin assignment uses documented setup or a server-side maintenance path, not a product role editor.

## Logical modules

Names may follow Convex conventions, but responsibilities must remain separate.

| Module | Responsibility |
|---|---|
| `auth` | Resolve Clerk identity to a Convex profile; require authenticated user or admin; never accept role or user ID from browser input. |
| `tools` | Public allowlist query, authenticated catalog, My listings, validated create/edit, owner/admin soft delete, and server-derived availability. |
| `loans` | My requests, Incoming requests, admin all-loans query, date/conflict checks, and explicit request/approve/decline/return mutations. |
| `profiles` | Current profile and admin-only one-way trusted-lender update. |
| `notifications` | Recipient-scoped reads and internal creation from verified automation source data. |
| `automation` | Store outbound events, call the configured n8n webhook, verify signed HTTP requests, expose overdue loans, and apply idempotent write-backs. |
| `http` | Register only the narrow signed automation routes. |

Internal Convex functions are used for scheduled or HTTP work that must not be callable as public client functions. The outbound action receives an internal automation-event reference and reloads authoritative data. It does not accept a browser-supplied recipient or status.

## Data model and indexes

The Developer owns the final schema syntax. The following fields and indexes are contractual.

### `profiles`

- Clerk subject, unique and indexed.
- `role`: `user` or `admin`.
- `trustedLender`: boolean, default false.

No public query projects a profile record, Clerk subject, or email. Email, phone, and address are not required and are not stored for this assignment.

### `tools`

- `ownerProfileId`.
- `name`, `category`, `condition`, and `description` under the PRD limits.
- Lifecycle state or equivalent soft-delete metadata: active or deleted.
- Creation and update times.

Indexes support owner-scoped listings and active catalog reads. Ownership always comes from the current profile at creation.

### `loans`

- `toolId`.
- `borrowerProfileId` derived from the current profile.
- `ownerProfileId` copied from the tool by Convex for stable authorization and history.
- `startDate` and `endDate` as validated `YYYY-MM-DD` UTC calendar dates.
- `status`: `pending`, `approved`, `declined`, or `returned`.
- Created, decided, and returned times as applicable.

Indexes support borrower, owner, tool plus status, status plus end date, and admin reads. The server verifies that the owner snapshot matches the tool when creating the record. No client may provide either profile reference.

### `notifications`

- `recipientProfileId`.
- Narrow `kind`: borrow created, borrow approved, borrow declined, borrow returned, or overdue reminder.
- `loanId` and tool display snapshot or server-derived display fields needed for the notification.
- `eventId` linking the verified automation event.
- Created time and optional read time.

An index supports recipient-scoped reads. Notification text is rendered from narrow fields. n8n does not send arbitrary display text for Convex to trust or persist.

### `automationEvents`

- Unique `eventId`, indexed.
- Event type and direction.
- Target references such as loan, recipient, and source event.
- Processing state and timestamps.
- Narrow outcome or error summary without secrets.

A unique index plus a transaction-time lookup enforces idempotency. Convex stores an outbound borrow event before scheduling its delivery. The notification write-back resolves its recipient, status, and loan from this stored source event.

## Authorization and state enforcement

Every sensitive Convex query, mutation, action, and HTTP endpoint enforces its boundary on the server.

1. Public catalog is the sole unauthenticated data query. It constructs an allowlist object with `name` and `category` only.
2. Authenticated functions resolve the Clerk subject and current profile in Convex. Missing identity or profile is rejected.
3. Owner-scoped functions compare the resolved profile ID with stored ownership. They never compare against a caller-provided owner ID.
4. Admin functions check the stored Convex profile role. Browser claims and hidden UI are not authority.
5. Loan mutations expose intent-specific operations. There is no public `setStatus` mutation.
6. Availability and date conflicts are recomputed in request and approval transactions. The client does not submit availability.
7. HTTP automation routes have no Clerk fallback. They require the signed envelope below, validate the route-specific schema, and use server-loaded loan or source-event data for recipients and outcomes.
8. Internal scheduled functions are not public exports and load their inputs from stored IDs.

Admin role adds delete-any, all-loans read, and trusted-lender marking. Soft deletion blocks new requests and approval but preserves existing loan authorization and reminders. Admin role does not bypass another lender's approval, decline, return, or edit ownership.

## Query projections and data minimization

| Projection | Allowed fields |
|---|---|
| Public available tools | `name`, `category` only |
| Authenticated all tools | Tool ID, name, category, condition, description, derived availability, `isOwner`, and trusted-lender boolean if shown |
| My listings | Own tool fields and derived availability |
| My requests | Loan ID, referenced tool display fields, dates, status, and lifecycle times needed by the view |
| Incoming requests | Loan ID, tool display fields, dates, status, and lifecycle times needed for lender actions. No borrower email, phone, address, or Clerk subject. |
| Admin all loans | Loan fields, internal profile references needed for stated admin actions, and tool display fields. No email, phone, address, or Clerk subject. |
| Notifications | Current recipient's notification fields only |
| Overdue automation response | Loan ID, recipient profile ID, tool name, and end date |

The public response must not serialize a full tool document and remove fields afterward. It constructs the two-field object. Authenticated consumers receive booleans such as `isOwner` rather than another user's identity where identity is not required.

## Signed-envelope protocol

### Shared settings

- Secret environment variable: `AUTOMATION_SHARED_SECRET`.
- Algorithm: HMAC SHA-256.
- Digest encoding: lowercase hexadecimal.
- Signature version: `v1`.
- Character encoding: UTF-8.
- Timestamp: whole Unix seconds in base 10 with no sign, decimal point, whitespace, or leading zero except the value `0`.
- Freshness window: accept when `abs(receiverNowUnixSeconds - timestamp) <= 300`. Reject timestamps more than 300 seconds old and more than 300 seconds in the future.
- All signed routes use `POST`, `Content-Type: application/json`, no query string, and the exact path listed in the route contract.

The same take-home secret is used in both directions. Production must use per-service secrets, rotation, and a replay store.

### Required headers

```text
X-LendLoop-Timestamp: <timestamp>
X-LendLoop-Event-Id: <eventId>
X-LendLoop-Signature: v1=<64 lowercase hexadecimal characters>
```

Header names are case-insensitive under HTTP. Values are not trimmed or normalized for signing. Senders must emit the exact value grammar above. An event ID is a nonempty, printable ASCII string of at most 200 characters and contains no newline.

### Envelope

Every signed request body is an envelope:

```json
{
  "version": "1",
  "timestamp": 1735689600,
  "eventId": "stable-event-id",
  "type": "route-specific.type",
  "payload": {}
}
```

`timestamp` is a JSON integer whose decimal representation equals `X-LendLoop-Timestamp`. `eventId` equals `X-LendLoop-Event-Id`. The sender may create the JSON without whitespace or with whitespace. The signature covers the exact transmitted bytes, so an intermediary must not reserialize the body.

### Canonical string and signature

Let:

- `rawBodyBytes` be the exact request body bytes sent on the wire.
- `bodyHash` be lowercase hexadecimal SHA-256 of `rawBodyBytes`.
- `method` be uppercase `POST`.
- `path` be the exact path beginning with `/`, with no scheme, host, query, or trailing slash unless the route below includes one.

Construct this UTF-8 string with line-feed bytes (`0x0a`) and no trailing line feed:

```text
lendloop-v1
<timestamp>
<eventId>
POST
<path>
<bodyHash>
```

Compute:

```text
expected = lowercase_hex(HMAC_SHA256(UTF8(AUTOMATION_SHARED_SECRET), UTF8(canonicalString)))
header = "v1=" + expected
```

The fixed test vector below uses the public test fixture secret `lendloop-test-secret`. It is not an environment credential. The raw body is one line with no final newline:

```json
{"version":"1","timestamp":1735689600,"eventId":"overdue-scan:2025-01-01","type":"overdue.scan.request","payload":{}}
```

Its byte length is 117 and its body hash is:

```text
e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de
```

The canonical string is:

```text
lendloop-v1
1735689600
overdue-scan:2025-01-01
POST
/automation/overdue-loans
e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de
```

The expected header is:

```text
X-LendLoop-Signature: v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd
```

A unit test can set receiver time to `1735689600` to pass freshness. The receiver computes the body hash from raw bytes, computes the expected HMAC, and compares the 32-byte decoded digests with a constant-time comparison. A malformed or wrong-length signature is rejected without a side effect.

### Verification order

1. Require the three headers and their exact value grammar.
2. Parse the header timestamp and reject it outside the inclusive 300-second window in either direction.
3. Compute the body hash from exact raw bytes and the HMAC for the request's fixed method and path.
4. Decode and compare signature bytes in constant time.
5. Parse JSON. Require exactly the envelope fields and the route-specific payload schema.
6. Require body version `1`, body timestamp equal to the header timestamp, and body event ID equal to the header event ID.
7. Require the route-specific type.
8. Apply authorization, current-state checks, and idempotency before the side effect.

Authentication, freshness, and schema failures return a non-2xx response and create no notification or automation activity. Retry attempts keep the stable event ID but may use a new timestamp, body serialization, and signature.

## Endpoint and webhook contracts

All IDs are opaque strings. All dates are UTC `YYYY-MM-DD` values. Error responses use a non-2xx status and a narrow JSON error code without secrets or stack traces.

### Convex to n8n: borrow request webhook

- Method and path: `POST /webhook/lendloop-borrow-request` on `N8N_WEBHOOK_BASE_URL`.
- Authentication: signed envelope.
- Types: `borrow.request.created` and `borrow.request.status_changed`.
- Stable event ID: generated and stored by Convex for that committed creation or transition. Delivery retries reuse it.

Payload:

```json
{
  "loanId": "opaque",
  "recipientProfileId": "opaque",
  "toolName": "Drill",
  "startDate": "2025-01-10",
  "endDate": "2025-01-12",
  "status": "pending"
}
```

For creation, status is `pending` and the recipient is the lender. For approval, decline, or return, the recipient is the borrower and status is the committed target state. These are the fields needed to route and render the mock notification. No owner identity, Clerk subject, email, phone, address, description, or condition is sent.

Convex commits the loan transition and source `automationEvents` record before an internal action calls n8n. A network failure cannot roll back the loan. The event records a narrow delivery failure for diagnosis and can be retried with the same event ID.

### n8n to Convex: persist borrow notification

- Method and path: `POST /automation/borrow-notifications`.
- Type: `borrow.notification.persist`.
- Stable event ID: `borrow-notification:<sourceEventId>`.

Payload:

```json
{
  "sourceEventId": "opaque-source-event-id"
}
```

After signature verification, Convex loads the source outbound event and derives the recipient, kind, loan, tool display, and status. It does not trust n8n to choose them. In one mutation, Convex checks the write-back event ID, inserts at most one notification and one processing event, and returns:

```json
{"ok":true,"duplicate":false}
```

A retry of an already successful ID returns HTTP 200 with `duplicate: true` and creates nothing.

### n8n to Convex: get overdue loans

- Method and path: `POST /automation/overdue-loans`.
- Type: `overdue.scan.request`.
- Stable event ID: `overdue-scan:<UTC YYYY-MM-DD>` for the scheduled run. A manual test may use a unique suffix.

Payload:

```json
{}
```

Convex derives the current UTC date. It returns approved, unreturned loans whose end date is earlier than that date:

```json
{
  "loans": [
    {
      "loanId": "opaque",
      "recipientProfileId": "opaque",
      "toolName": "Drill",
      "endDate": "2024-12-31"
    }
  ]
}
```

The response has no owner identity, Clerk subject, email, phone, address, description, or condition. Repeating this read is safe. The request event may be recorded for diagnostics, but it does not create a notification.

### n8n to Convex: persist overdue reminder and status

- Method and path: `POST /automation/overdue-reminders`.
- Type: `overdue.reminder.persist`.
- Stable event ID: `overdue-reminder:<loanId>:<reminderDate>`.

Payload:

```json
{
  "loanId": "opaque",
  "reminderDate": "2025-01-01"
}
```

Convex verifies that `reminderDate` is the current UTC date and that the server-loaded loan is still approved, unreturned, and overdue. It derives the borrower and notification data. In one mutation it inserts at most one reminder notification and one successful automation record for the event ID. The response is:

```json
{"ok":true,"duplicate":false}
```

A retry of a successful event returns HTTP 200 with `duplicate: true` and creates nothing. A different UTC reminder date has a different event ID, so a still-overdue borrower can receive the required daily reminder.

## Idempotency and concurrency

- Event IDs identify effects, not transport attempts. A retry never invents a new ID.
- Borrow creation or status transition stores one source event after the state change. Retried delivery references that source event.
- Borrow-notification write-back uses `borrow-notification:<sourceEventId>`.
- Daily reminder write-back uses `overdue-reminder:<loanId>:<UTC reminder date>`.
- Convex checks the indexed event ID and creates the notification plus automation outcome in one transaction. Concurrent repeats result in one successful insertion and safe duplicate responses.
- Duplicate success is HTTP 200 because n8n should stop retrying an effect that already happened.
- Failed validation or current-state checks do not reserve the event ID as successful. The error remains visible to n8n and may be retried after the cause is fixed.
- The loan status and due state are reloaded for each write-back. A signed request is authenticated automation input, not authority over current state.

## n8n workflow boundaries

### Borrow request notification

1. Webhook receives raw body and required headers.
2. Verification occurs before any Convex call or notification side effect.
3. The workflow calls the signed borrow-notification endpoint using the source event ID.
4. Convex persists the mock in-app notification.
5. A duplicate response is a successful no-op.

### Daily overdue reminder

1. A schedule runs once daily in the documented timezone, UTC by default.
2. n8n sends a signed overdue scan request.
3. It processes each returned loan independently.
4. It sends a signed reminder write-back with the stable per-loan, per-day event ID.
5. Convex persists the notification and reminder outcome idempotently.

Both exports use environment expressions or named credentials. They contain no secret value. Convex HTTP calls must have bounded retries. A terminal failure must fail the n8n execution or enter a documented error workflow. `continue on fail` cannot silently turn a failed required write-back into success. n8n execution history and the workflow documentation provide failure visibility. The n8n Builder must verify the exact node fields against the chosen n8n version and record import and execution evidence. JSON parsing alone is not execution evidence.

## Environment and secret boundaries

Required names are placeholders in `.env.example`:

- Clerk publishable key, secret key, and JWT issuer domain.
- Convex deployment, public URL, and automation base URL.
- `AUTOMATION_SHARED_SECRET`.
- n8n host, port, protocol, webhook base URL, encryption key, and timezone.

Real values stay in ignored `.env` files, Convex environment configuration, or n8n credentials. Workflow exports may contain credential names or environment expressions only. Logs, errors, notifications, and `automationEvents` never store the shared secret, signature, Clerk token, or complete raw signed request.

## Verification boundaries

The following behavior needs independent tests or execution evidence before acceptance:

- public projection has exactly the allowed fields;
- every owner, borrower, and admin denial path in the PRD;
- invalid dates, conflicts, and every invalid transition;
- current and future availability derivation;
- valid signatures in each direction;
- missing, malformed, wrong, stale, and future signatures;
- body/header mismatch and body reserialization after signing;
- duplicate borrow and reminder write-backs under retry;
- current-state rejection for a no-longer-overdue loan;
- both workflow JSON files parse and import into the documented n8n version;
- n8n manual positive execution and visible failure path, when local credentials and services are available.
