ISSUES

# Developer Phase 1 review

## Scope reviewed

I read the complete operating contract, task board, master brief, PM PRD, architecture, acceptance checklist, and PM handoff. This review is limited to module boundaries and contracts; no feature code was written.

I applied `architect` by comparing the selected narrow-route, single-loan-lifecycle shape with the rejected generic endpoint/separate-record shape. The selected shape is smaller and gives Convex sole ownership of identity-derived state, availability, transitions, projections, and idempotency. I applied `principle-boundary-discipline` by tracing Clerk identity, browser input, Convex HTTP raw bytes, n8n payloads, environment values, and time across their trust boundaries.

## Findings requiring correction

### 1. HIGH — authenticated profile provisioning has no callable owner

**Evidence:** `docs/architecture.md:28` says new profiles default to `user`, while `docs/architecture.md:103` says a missing profile is rejected. No module or route owns creation of a profile for a newly authenticated Clerk subject. Queries cannot create it, and the contract intentionally does not define a Clerk webhook.

**Impact:** a valid Clerk user can authenticate but cannot enter any required authenticated flow unless their profile was pre-seeded out of band. That weakens the Section 1 signed-in-user experience and leaves role initialization ambiguous.

**Smallest correction:** add one authenticated, idempotent `profiles.ensureCurrent` mutation to the architecture contract. It accepts no subject, role, or trusted flag from the browser; derives the Clerk subject from Convex identity; returns the existing profile or inserts `{ role: "user", trustedLender: false }`; and handles concurrent first calls through the indexed subject lookup in one mutation. Keep admin promotion in documented server-side setup. State whether the authenticated shell calls this once before protected queries.

**Required seam/evidence:** tests for unauthenticated rejection, default-user creation, repeat-safe return, and inability to choose role, subject, or trusted status.

### 2. HIGH — stable write-back IDs are documented but not explicitly enforced from payload fields

**Evidence:** `docs/architecture.md:272` names `borrow-notification:<sourceEventId>` and `docs/architecture.md:323` names `overdue-reminder:<loanId>:<reminderDate>`, but the verification order at lines 227–236 requires only header/body equality plus route schema. It does not require Convex to recompute the route-specific ID and compare it with the signed envelope ID.

**Impact:** a buggy or compromised holder of the shared n8n secret could resend the same source event or same loan/day with a different signed event ID and bypass the indexed deduplication lookup, creating duplicate notifications and automation records. This conflicts with one borrow notification per source event and one reminder per loan/day.

**Smallest correction:** after signature and schema verification, require:

- borrow write-back `envelope.eventId === "borrow-notification:" + payload.sourceEventId`;
- overdue write-back `envelope.eventId === "overdue-reminder:" + payload.loanId + ":" + payload.reminderDate`.

Build these IDs with shared pure helpers and reject a mismatch before side effects. The server must continue deriving recipient and display data from stored records.

**Required seam/evidence:** negative tests with valid signatures but alternate event IDs, plus repeated and concurrent calls proving one notification and one processing event.

### 3. MEDIUM — duplicate lookup order is ambiguous when current state changes after success

**Evidence:** `docs/architecture.md:288` and `:340` promise HTTP 200 with `duplicate: true` after a successful retry, while `:334`, `:350`, and verification step 8 combine current-state checks and idempotency without ordering them. A reminder may succeed and the loan may then be returned before the same write-back is retried.

**Impact:** an implementation that validates “still approved, unreturned, and overdue” before checking the successful event ID would reject that retry instead of returning the promised safe duplicate response.

**Smallest correction:** specify the write-back mutation order: (1) look up the validated, derived event ID; (2) if a successful processing event exists, return `{ ok: true, duplicate: true }` without re-evaluating mutable loan state; (3) otherwise load and validate current authoritative state; (4) insert the notification and successful processing event atomically. Validation failures do not reserve the ID.

**Required seam/evidence:** succeed once, change the loan to returned, retry the identical write-back, and prove HTTP 200 with no additional records. Separately prove that a first write-back for a no-longer-overdue loan rejects without reserving the event ID.

## Accepted design and implementation seams

- The proposed modules are proportional. `auth`, `profiles`, `tools`, `loans`, `notifications`, `automation`, and `http` each have a single state owner; no repository or provider abstraction is needed.
- Convex correctly owns identity resolution, application role, ownership, availability, state transitions, projections, notification authority, and final idempotency decisions. Browser and n8n inputs are intent only.
- One loan record through `pending`, `approved`, `declined`, and `returned` is implementable and avoids synchronization with a second loan table.
- Intent-specific mutations and narrow signed HTTP routes are preferable to generic `setStatus` or generic automation endpoints.
- The public projection is an explicit `{ name, category }` allowlist and does not serialize then redact a full tool.
- Raw-body HMAC canonicalization is precise: exact bytes are hashed, method/path are fixed, timestamp grammar and inclusive ±300-second window are defined, and malformed signatures are rejected before JSON side effects. The published vector independently reproduced as 117 bytes, the documented body hash, and the documented signature.
- Convex can preserve exact outbound bytes by signing the same encoded body it sends and can read inbound HTTP bytes before JSON parsing. The n8n Builder must still confirm raw-body access and exact send-as-raw-string node settings against the selected n8n version; JSON reserialization is forbidden by this contract.
- Deterministic tests should keep thin Convex adapters around pure helpers for strict UTC date parsing/range overlap, current UTC date from an injected clock, event-ID construction, canonical-string construction, and signature verification from raw bytes plus `nowSeconds`. Framework request and database types should not leak into those helpers.
- Convex indexes are not database-declared unique constraints. Implementation should use indexed equality lookups plus Convex transactional conflict handling to establish logical uniqueness for Clerk subjects and event IDs.

## Verification performed

- Independently reproduced the fixed HMAC vector with Python SHA-256/HMAC: body length `117`, body hash `e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de`, signature `8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd`.
- Acceptance-matrix inspection found 80 unique requirement IDs after excluding repeated Markdown table headers.
- Contradiction inspection found the three contract issues above; therefore this review does not mislabel the contract as passing.
- Final tracked-secret and diff checks are recorded in `.audit/lendloop-decisions.tsv`.

## Phase 1 gate recommendation

**ISSUES — do not open Phase 2 yet.** The overall shape and signing protocol are accepted, but PM should make the three smallest contract corrections above and return them for a focused Developer re-review. After those corrections, the contract should be implementable without weakening Section 1. n8n raw-body capability remains a required version-specific confirmation before workflow implementation, not evidence that has already run.
