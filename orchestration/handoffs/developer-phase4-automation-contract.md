# Phase 4 Convex automation contract for n8n

Date: 2026-12-10
Owner: Developer
Status: focused bounded-body revision awaiting a new PM contract hash approval

This file is the exact implementation handoff for the n8n Builder. It does not claim n8n import or execution. `docs/architecture.md` remains the approved product contract; the details below identify the implemented Convex names, responses, and retry behavior.

## Environment boundary

Convex backend environment:

- `AUTOMATION_SHARED_SECRET`: shared take-home HMAC secret.
- `N8N_WEBHOOK_BASE_URL`: n8n origin/base URL, without the webhook path.

n8n environment or credential configuration:

- the same `AUTOMATION_SHARED_SECRET` value;
- `CONVEX_AUTOMATION_BASE_URL`: Convex HTTP actions origin ending in `.convex.site`, without an automation path.

No secret belongs in workflow JSON, source, an event, a notification, an error body, or a log. The string `lendloop-test-secret` below is only the approved public vector fixture.

## Signing protocol

All signed requests use:

- method: exact uppercase `POST`;
- exact route path listed below;
- no query string and no unlisted trailing slash;
- exact `Content-Type: application/json`;
- no `Content-Encoding` header; receivers reject the header's presence with `CONTENT_ENCODING_NOT_ALLOWED` before reading or hashing the body, including values such as `identity`, `gzip`, and `br`;
- UTF-8 request body length from 1 through 65,536 raw bytes inclusive; Convex streams `Request.body` with that maximum, while n8n obtains its runtime raw-body buffer only after metadata/header/freshness checks and applies the same maximum; neither trusts `Content-Length`, and both reject empty or oversized input before hashing/parsing/effects;
- exact raw UTF-8 request body bytes for accepted-size input;
- SHA-256 body hash and HMAC-SHA256 signature;
- lowercase hexadecimal digests.

Required headers:

```text
X-LendLoop-Timestamp: <whole Unix seconds>
X-LendLoop-Event-Id: <stable event ID>
X-LendLoop-Signature: v1=<64 lowercase hex characters>
```

Header grammar is strict:

- timestamp: `0` or a base-10 positive integer with no sign, leading zero, decimal point, or whitespace;
- event ID: 1–200 printable ASCII characters (`0x20` through `0x7e`), with no newline;
- signature: exact lowercase `v1=` followed by exactly 64 lowercase hexadecimal characters.

Freshness is inclusive. A receiver accepts an absolute timestamp difference of exactly 300 seconds and rejects 301 seconds in the past or future.

Envelope fields are exact; no extra top-level fields are accepted:

```json
{
  "version": "1",
  "timestamp": 1735689600,
  "eventId": "stable-event-id",
  "type": "route-specific.type",
  "payload": {}
}
```

`timestamp` is a safe JSON integer equal to the timestamp header. `eventId` equals the event-ID header. `version` is the string `"1"`. The route type and payload schema must match exactly.

The canonical UTF-8 string uses line-feed characters and has no trailing line feed:

```text
lendloop-v1
<timestamp header value>
<event ID header value>
POST
<exact path>
<lowercase SHA-256 hex of exact raw body bytes>
```

The signature is:

```text
v1=<lowercase_hex(HMAC_SHA256(UTF8(secret), UTF8(canonical_string)))>
```

The receiver hashes the exact body bytes. Signing compact JSON and sending reserialized or pretty-printed JSON fails.

### Approved fixed vector

Secret: `lendloop-test-secret`

Raw body, one line and no final newline (117 UTF-8 bytes):

```json
{"version":"1","timestamp":1735689600,"eventId":"overdue-scan:2025-01-01","type":"overdue.scan.request","payload":{}}
```

Body SHA-256:

```text
e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de
```

Signature header:

```text
v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd
```

Convex implementation: `convex/automationSigning.ts`. It compares decoded 32-byte digests with a constant-time byte loop after strict signature grammar validation.

## Convex to n8n borrow webhook

```text
POST <N8N_WEBHOOK_BASE_URL>/webhook/lendloop-borrow-request
```

Types:

- `borrow.request.created` for creation;
- `borrow.request.status_changed` for approval, decline, or return.

Convex source event IDs are stable:

```text
borrow-event:<loanId>:pending
borrow-event:<loanId>:approved
borrow-event:<loanId>:declined
borrow-event:<loanId>:returned
```

Exact payload fields:

```json
{
  "loanId": "opaque-convex-id",
  "recipientProfileId": "opaque-convex-id",
  "toolName": "Drill",
  "startDate": "2025-01-10",
  "endDate": "2025-01-12",
  "status": "pending"
}
```

There are no other payload fields. Creation has `status: "pending"` and the listing owner as recipient. Status events use the committed target status and borrower as recipient.

Convex commits the domain change and outbound `automationEvents` source record in one mutation before scheduling delivery. Every delivery attempt reloads that source event and signs a new exact envelope with the same event ID. A 2xx webhook response records `succeeded`. Network/configuration/non-2xx failure records only `configuration_error`, `network_error`, or `http_<status>` and leaves the loan committed. Convex automatically makes at most three total attempts using the same event ID, with approximately 1-second and 2-second delays after the first two failures. The internal delivery action accepts that same stored ID for any later internal retry.

The n8n workflow must verify the signature and freshness before any effect. It then calls the borrow-notification write-back below with the source event ID from this envelope.

## Persist borrow notification

```text
POST <CONVEX_AUTOMATION_BASE_URL>/automation/borrow-notifications
Type: borrow.notification.persist
```

Exact payload:

```json
{"sourceEventId":"borrow-event:<loanId>:<status>"}
```

Derived write-back ID:

```text
borrow-notification:<sourceEventId>
```

Derivation is literal concatenation with no trimming, normalization, or case conversion. The derived ID must be used in both envelope and header. Convex recomputes it and rejects any alternate validly signed ID before a database lookup.

Convex loads the source event, loan, and tool. n8n does not send recipient, kind, status, tool name, or message content. Convex maps source status to `borrow_created`, `borrow_approved`, `borrow_declined`, or `borrow_returned` and derives the correct owner/borrower.

First success:

```json
{"ok":true,"duplicate":false}
```

Successful retry, including after later loan state changes:

```json
{"ok":true,"duplicate":true}
```

A missing/invalid source is non-2xx and reserves no write-back ID.

## Signed overdue scan

```text
POST <CONVEX_AUTOMATION_BASE_URL>/automation/overdue-loans
Type: overdue.scan.request
Payload: {}
```

Scheduled event ID:

```text
overdue-scan:<UTC YYYY-MM-DD>
```

A manual test may use a unique printable suffix while retaining the same signed route/type/payload contract.

Convex derives the current UTC date and returns only approved, unreturned loans whose `endDate` is earlier than today:

```json
{
  "loans": [
    {
      "loanId": "opaque-convex-id",
      "recipientProfileId": "opaque-convex-id",
      "toolName": "Drill",
      "endDate": "2024-12-31"
    }
  ]
}
```

No owner identity, Clerk subject, email, address, phone, description, condition, or loan status is returned. Repeating the scan is a safe read.

## Persist overdue reminder

```text
POST <CONVEX_AUTOMATION_BASE_URL>/automation/overdue-reminders
Type: overdue.reminder.persist
```

Exact payload:

```json
{"loanId":"opaque-convex-id","reminderDate":"2025-01-01"}
```

Derived write-back ID:

```text
overdue-reminder:<loanId>:<reminderDate>
```

Derivation is literal concatenation with no trimming, normalization, or case conversion. The derived ID must be used in both envelope and header. Convex recomputes it and rejects an alternate validly signed ID before lookup.

For a first attempt, `reminderDate` must equal Convex's current UTC date and the server-loaded loan must still be approved, unreturned, and overdue. Convex derives borrower, tool name, and notification kind.

First success:

```json
{"ok":true,"duplicate":false}
```

Successful retry:

```json
{"ok":true,"duplicate":true}
```

Duplicate lookup occurs before mutable loan state. A successful reminder followed by a return still produces the duplicate response and no new record. A first invalid attempt is non-2xx, inserts no event/notification, and leaves the ID available for a later valid attempt. A new UTC reminder date produces a new ID.

## Validation and response behavior

Verification order is fixed:

1. exact request method/path/query/content type and absence of `Content-Encoding`;
2. strict signing-header grammar;
3. inclusive timestamp freshness;
4. configured shared secret;
5. raw-body consumption under the shared 65,536-byte boundary without relying on `Content-Length`: Convex streams `Request.body`; n8n then obtains and bounds its runtime raw-body buffer;
6. exact raw-body hash, HMAC, lowercase hex decode, and constant-time 32-byte digest comparison;
7. JSON parse and exact envelope fields;
8. version/header timestamp/header event-ID equality and exact route type;
9. exact route payload schema;
10. write-back derived-ID equality;
11. duplicate-first transactional mutation;
12. authoritative source/loan checks and atomic notification plus successful activity insertion.

Steps 1–4 perform no application body read. Metadata, signing-header, freshness, configuration, body, signature, envelope, payload, or derived-ID failures happen before effects. Convex error responses are non-2xx JSON containing only a narrow `code`. Implemented Convex codes include:

- `INVALID_REQUEST`, `CONTENT_ENCODING_NOT_ALLOWED`, `INVALID_HEADERS`, `STALE_TIMESTAMP`, `EMPTY_BODY`, `BODY_TOO_LARGE`, `INVALID_BODY`, `INVALID_SIGNATURE`;
- `INVALID_ENVELOPE`, `INVALID_PAYLOAD`, `EVENT_ID_MISMATCH`;
- `EVENT_ID_CONFLICT`, `SOURCE_EVENT_NOT_FOUND`, `SOURCE_EVENT_INVALID`;
- `LOAN_NOT_FOUND`, `TOOL_NOT_FOUND`, `INVALID_REMINDER_DATE`, `LOAN_NOT_OVERDUE`;
- `AUTOMATION_NOT_CONFIGURED` when the Convex backend secret is absent.

For the matching inbound n8n verifier, zero bytes, more than 65,536 bytes, or failure to obtain the raw-body buffer map to `LENDLOOP_REJECTED:INVALID_REQUEST`; n8n workflow errors are not Convex HTTP responses.

The workflow should treat duplicate 200 responses as success and every non-2xx response as a visible failed attempt eligible for its bounded retry/error path. It must not use `continue on fail` to turn a required failed write-back into workflow success.

## Transaction and concurrency guarantees

Both write-backs query `automationEvents.by_event_id` and insert the notification plus successful inbound event in one Convex mutation. Concurrent first requests serialize through Convex transaction conflict handling. Exactly one returns `duplicate: false`; all committed retries return `duplicate: true`. There is one notification and one successful inbound activity per derived event ID.

No current-user/admin activity UI or query was added. Required state already remains inspectable in `automationEvents`; the optional bonus is not a workflow blocker.

## Developer evidence

`tests/automation.test.ts` covers the fixed vector, 300/301-second boundaries, malformed/missing/bad signatures, zero-byte consumption for metadata/signing/freshness rejection, the exact 65,536-byte body boundary, empty and oversized bodies, path/raw-byte binding, exact envelopes and payloads, alternate IDs, overdue projection, repeated/concurrent write-backs, invalid-first behavior, state-change-after-success duplicates, server-derived recipients/content, minimal outbound payload, source-event generation, successful signed delivery, recorded retryable failure, and rejection of `identity`, `gzip`, and `br` Content-Encoding headers across all three routes with no effects. This bounded-body contract revision requires a new PM SHA-256 approval before use.
