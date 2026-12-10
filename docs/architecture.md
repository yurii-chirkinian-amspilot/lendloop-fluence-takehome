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
| Next.js App Router | Routes, server/client rendering, forms, display state, category-filter selection, calling typed Convex functions, and gating the authenticated shell on `profiles.ensureCurrent` | Identity truth, role, ownership, availability, transitions, automation trust, or idempotency |
| Clerk | Authentication, session, and stable user subject | LendLoop role, trusted-lender status, tool ownership, or loan status |
| Convex | Profiles, roles, trusted flag, tools, ownership, loan lifecycle, availability, notifications, automation-event state, authorization, signed HTTP endpoints, and public/private projections | n8n schedules or n8n execution history |
| n8n borrow workflow | Verify a Convex-signed event, request notification persistence through a signed Convex write-back, retries, and visible execution errors | Loan state, recipient authority, public data, or final idempotency decision |
| n8n daily workflow | Daily UTC schedule, signed overdue query, one signed reminder write-back per result, retries, and visible execution errors | Deciding whether a loan is overdue, who the borrower is, or whether a write-back is a duplicate |

Clerk proves who the caller is. Convex profiles keyed by Clerk subject own the application role and trusted-lender flag. The authenticated shell calls `profiles.ensureCurrent` before profile-dependent queries. That mutation alone creates a missing profile with role `user` and `trustedLender: false`. Demo admin assignment uses documented setup or a server-side maintenance path, not a product role editor.

## Logical modules

Names may follow Convex conventions, but responsibilities must remain separate.

| Module | Responsibility |
|---|---|
| `auth` | Resolve Clerk identity to a Convex profile; require authenticated user or admin; never accept role or user ID from browser input. |
| `tools` | Public allowlist query, authenticated catalog, My listings, validated create/edit, owner/admin soft delete, and server-derived availability. |
| `loans` | My requests, Incoming requests, admin all-loans query, date/conflict checks, and explicit request/approve/decline/return mutations. |
| `profiles` | Idempotent current-profile initialization, current profile reads, and admin-only one-way trusted-lender update. |
| `notifications` | Recipient-scoped reads and internal creation from verified automation source data. |
| `automation` | Store outbound events, call the configured n8n webhook, verify signed HTTP requests, expose overdue loans, and apply idempotent write-backs. |
| `http` | Register only the narrow signed automation routes. |

Internal Convex functions are used for scheduled or HTTP work that must not be callable as public client functions. The outbound action receives an internal automation-event reference and reloads authoritative data. It does not accept a browser-supplied recipient or status.

## Authenticated profile initialization

`profiles.ensureCurrent` is a public authenticated Convex mutation with an exact empty argument object. The authenticated App Router dashboard shell calls it once after Clerk authentication and waits for success before issuing profile-dependent queries or rendering protected actions. The shell owns this call. Protected feature queries and mutations do not create profiles implicitly.

The mutation follows this contract in one Convex transaction:

1. Obtain Convex identity and reject when it is absent.
2. Derive the Clerk subject from that identity. Do not read subject, role, or trusted status from arguments or browser claims.
3. Query the indexed Clerk-subject field.
4. If one profile exists, return its profile ID, role, and trusted-lender flag unchanged.
5. If none exists, insert one profile with that subject, `role: "user"`, and `trustedLender: false`, then return the same narrow projection.

The equality lookup and insert occur in one mutation so Convex transactional conflict detection serializes concurrent first calls for the same indexed subject. Retried calls re-read and return the committed profile. Exactly one logical profile may exist per Clerk subject. Tests must issue concurrent first calls and assert that all calls resolve to the same profile ID and only one profile is stored.

The mutation cannot promote an admin, choose a subject, or set trusted status. Admin promotion remains a documented server-side setup step. Other protected functions reject a missing profile, which exposes a broken shell sequence instead of creating identity state from unrelated operations.

## Data model and indexes

The Developer owns the final schema syntax. The following fields and indexes are contractual.

### `profiles`

- Clerk subject, indexed and logically unique through `profiles.ensureCurrent`.
- `role`: `user` or `admin`.
- `trustedLender`: boolean, default false.

Convex indexes are not declared unique constraints. The indexed equality read and insert in one mutation, plus transactional conflict handling, establish one profile per subject and must have a concurrency test. No public query projects a profile record, Clerk subject, or email. Email, phone, and address are not required and are not stored for this assignment.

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

- Event ID, indexed and logically unique per effect.
- Event type and direction.
- Target references such as loan, recipient, and source event.
- Processing state and timestamps.
- Narrow outcome or error summary without secrets.

An indexed event-ID lookup plus a transaction-time check enforces logical uniqueness; a Convex index is not a declared unique constraint. Convex stores an outbound borrow event before scheduling its delivery. The notification write-back resolves its recipient, status, and loan from this stored source event. An inbound write-back reserves its derived event ID only when its notification and successful processing event commit atomically. A rejected first attempt stores no processing event under that ID.

## Authorization and state enforcement

Every sensitive Convex query, mutation, action, and HTTP endpoint enforces its boundary on the server.

1. Public catalog is the sole unauthenticated data query. It constructs an allowlist object with `name` and `category` only.
2. `profiles.ensureCurrent` requires Clerk identity, derives the subject, and may create only the default profile described above. It rejects missing identity.
3. Every other authenticated function resolves the Clerk subject and current profile in Convex. Missing identity or profile is rejected.
4. Owner-scoped functions compare the resolved profile ID with stored ownership. They never compare against a caller-provided owner ID.
5. Admin functions check the stored Convex profile role. Browser claims and hidden UI are not authority.
6. Loan mutations expose intent-specific operations. There is no public `setStatus` mutation.
7. Availability and date conflicts are recomputed in request and approval transactions. The client does not submit availability.
8. HTTP automation routes have no Clerk fallback. They require the signed envelope below, validate the route-specific schema, recompute write-back event IDs, and use server-loaded loan or source-event data for recipients and outcomes.
9. Internal scheduled functions are not public exports and load their inputs from stored IDs.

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
- All signed routes use `POST`, `Content-Type: application/json`, no query string, no `Content-Encoding` header, and the exact path listed in the route contract.
- Signed bodies are 1 through 65,536 raw bytes inclusive. Convex streams `Request.body` with that maximum; n8n obtains its runtime raw-body buffer only after metadata/header/freshness checks and applies the same maximum. Neither trusts `Content-Length`. Empty and oversized bodies reject before hashing, parsing, or effects.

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

1. Require exact `POST`, route path, no query string, exact `Content-Type: application/json`, and no `Content-Encoding` header.
2. Require the three signing headers and their exact value grammar.
3. Parse the header timestamp and reject it outside the inclusive 300-second window in either direction.
4. Require the configured shared secret.
5. Consume the raw body under the shared 65,536-byte boundary without relying on `Content-Length`. Convex streams `Request.body` and returns `EMPTY_BODY`, `BODY_TOO_LARGE`, or `INVALID_BODY`; n8n then obtains its raw-body buffer and maps all three body-boundary failures to `LENDLOOP_REJECTED:INVALID_REQUEST`.
6. Compute the body hash from the exact collected bytes and the HMAC for the request's fixed method and path.
7. Decode and compare the already grammar-validated 32-byte signature digest in constant time.
8. Parse JSON. Require exactly the envelope fields and the route-specific payload schema.
9. Require body version `1`, body timestamp equal to the header timestamp, body event ID equal to the header event ID, and the route-specific type.
10. For a write-back route, recompute the expected event ID from validated payload fields with the route-specific pure helper below. Require exact byte-for-byte string equality between that expected ID and the already matched envelope/header ID. Reject a mismatch before an idempotency lookup or side effect.
11. Pass the recomputed event ID into the duplicate-first transaction described under Idempotency and concurrency. Non-write-back routes continue to their route-specific authorization and state checks.

Metadata, signing-header, freshness, configuration, body-size, authentication, schema, type, or derived-ID failures return a non-2xx response and create no notification or automation activity. Metadata/header/freshness failures consume no body bytes. Retry attempts keep the stable event ID but may use a new timestamp, body serialization, and signature.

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
- Required derivation: `borrowNotificationEventId(sourceEventId)` returns the exact string `"borrow-notification:" + sourceEventId` without case conversion, trimming, or other normalization.

Payload:

```json
{
  "sourceEventId": "opaque-source-event-id"
}
```

After signature and route-schema verification, Convex computes `borrowNotificationEventId(payload.sourceEventId)` and requires it to equal the signed envelope/header event ID. A valid signature with an alternate ID is rejected before a lookup or side effect.

The write-back mutation first checks that recomputed ID for a successful processing event. If found, it returns HTTP 200 with `duplicate: true` without reloading mutable loan state. Otherwise it loads the source outbound event and derives the recipient, kind, loan, tool display, and status. It does not trust n8n to choose them. It atomically inserts at most one notification and one successful processing event, then returns:

```json
{"ok":true,"duplicate":false}
```

Concurrent first calls serialize to one insertion and safe duplicate responses.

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
- Required derivation: `overdueReminderEventId(loanId, reminderDate)` returns the exact string `"overdue-reminder:" + loanId + ":" + reminderDate` without case conversion, trimming, or other normalization.

Payload:

```json
{
  "loanId": "opaque",
  "reminderDate": "2025-01-01"
}
```

After signature and route-schema verification, Convex computes `overdueReminderEventId(payload.loanId, payload.reminderDate)` and requires it to equal the signed envelope/header event ID. A valid signature with an alternate ID is rejected before a lookup or side effect.

The write-back mutation first checks that recomputed ID for a successful processing event. If found, it returns HTTP 200 with `duplicate: true` without checking whether the loan is still overdue or returned. Otherwise Convex verifies that `reminderDate` is the current UTC date and that the server-loaded loan is still approved, unreturned, and overdue. It derives the borrower and notification data. In one transaction it inserts at most one reminder notification and one successful processing event. The first success response is:

```json
{"ok":true,"duplicate":false}
```

If the first attempt has invalid current state, it returns a non-2xx response and writes neither a notification nor a processing event, so the event ID is not reserved. A successful retry returns HTTP 200 with `duplicate: true` and creates nothing even if the loan was returned after the first success. A different UTC reminder date has a different event ID, so a still-overdue borrower can receive the required daily reminder.

## Idempotency and concurrency

Event IDs identify effects, not transport attempts. A retry never invents a new ID. Borrow creation or status transition stores one source event after the state change, and retried delivery references it.

Write-back IDs are server-derived. The shared pure helpers are `borrowNotificationEventId(sourceEventId)` and `overdueReminderEventId(loanId, reminderDate)`. After signature and schema verification, Convex recomputes the applicable ID and requires exact equality with the signed envelope/header ID. The recomputed value, not a separately trusted header value, is the lookup key.

Each write-back transaction uses this order:

1. Look up the successful processing event by the validated, recomputed event ID.
2. If it exists, return HTTP 200 `{ "ok": true, "duplicate": true }` immediately. Do not re-evaluate mutable loan, due, recipient, or source state, and do not insert a record.
3. If it does not exist, load authoritative records and validate current route-specific state.
4. If current state is invalid, return a non-2xx error and insert neither the notification nor a processing event. The ID remains unreserved.
5. If current state is valid, insert one notification and one successful processing event atomically, then return HTTP 200 `{ "ok": true, "duplicate": false }`.

The indexed lookup and inserts share one Convex transaction. Concurrent first calls for one derived ID conflict and retry. One call commits the effect; every other call then follows step 2. A successful reminder followed by a loan return still follows step 2 when retried. A first reminder attempt against a returned or otherwise non-overdue loan follows step 4 and leaves no event record. A signed request is authenticated automation input, not authority over event identity or current state.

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
- unauthenticated profile initialization rejects, a first call creates default user state, repeats return the same profile unchanged, concurrent first calls leave one profile, and callers cannot select subject, role, or trusted status;
- every owner, borrower, and admin denial path in the PRD;
- invalid dates, conflicts, and every invalid transition;
- current and future availability derivation;
- valid signatures in each direction;
- missing, malformed, wrong, stale, and future signatures;
- body/header mismatch and body reserialization after signing;
- validly signed write-backs with alternate event IDs reject before side effects;
- repeated and concurrent borrow and reminder write-backs create one notification and successful processing event;
- a successful reminder, later loan return, and identical retry returns HTTP 200 duplicate without another record;
- a first write-back for a no-longer-overdue loan rejects without reserving its derived event ID;
- both workflow JSON files parse and import into the documented n8n version;
- n8n manual positive execution and visible failure path, when local credentials and services are available.
