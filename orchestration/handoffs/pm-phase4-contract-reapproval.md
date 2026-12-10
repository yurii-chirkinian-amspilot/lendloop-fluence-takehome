PASS

# PM focused Phase 4 contract reapproval

## Scope and verdict

Reviewer finding 2 is resolved by the focused Developer revision. The revised Convex raw-byte boundary and n8n-facing wording are approved.

This decision reviews only finding 2. Reviewer finding 1, the timing-dependent n8n future-301-second evidence case, remains **OPEN**. The full Phase 4 gate remains **ISSUES / IN PROGRESS** and is not passed by this artifact.

The n8n Builder is **AUTHORIZED TO PROCEED TO FINDING 1 REMEDIATION** using the revised contract identity below. The Builder must not rely on the superseded contract hash.

## Exact revised identity

- Finding 2 implementation commit: `6f7ee16a655544409bac4796df5d3e8454e7d512`.
- Focused handoff commit and reapproval base: `5425adc77646cd9bedac476776fdc73c1504e6b4`.
- Revised contract path: `orchestration/handoffs/developer-phase4-automation-contract.md`.
- Revised contract SHA-256: `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6`.
- Superseded contract SHA-256: `08b3c4091b400918ad736f0c4f3a874b0d430ef9179e692ddbf3d2c348bcf0b3`.

All prior approved signing, payload, event-ID, duplicate-first, server-authority, retry, and secret boundaries remain unchanged. The sole contract change is the explicit no-`Content-Encoding` request rule and its narrow error/evidence wording.

## Finding 2 closure

| Required point | Accepted evidence |
|---|---|
| Reject any `Content-Encoding` | The shared `verifiedEnvelope` boundary uses case-insensitive `request.headers.has("content-encoding")`; presence returns HTTP 400 with only `CONTENT_ENCODING_NOT_ALLOWED`. This includes `identity`, `gzip`, `br`, mixed header-name casing, and any other value. |
| Reject before body processing | The guard occurs before `request.arrayBuffer()`, signature verification, body hashing, JSON parsing, internal queries, mutations, or other effects. |
| Cover all routes | All three HTTP actions call the same guarded `verifiedEnvelope` function before route payload processing: overdue scan, borrow notification write-back, and overdue reminder write-back. |
| Prove zero effects | The focused test snapshots loans, automation events, and notifications; all three encodings on all three routes leave the snapshot unchanged. |
| Preserve unencoded success | The same test sends each valid route without `Content-Encoding` and receives HTTP 200. The two write-back routes create only their expected notification/activity effects. |
| Preserve canonical protocol | The approved 117-byte SHA-256/HMAC vector independently reproduces unchanged. No canonical string, freshness, payload, route, or event-ID code changed. |
| Preserve n8n ownership | Commits `6f7ee16` and `5425adc` change zero `n8n/**` paths. The Reviewer report is unchanged. |
| Keep wording exact and minimal | The contract adds only the header-absence rule, verification-order phrase, narrow error code, focused evidence sentence, and approval status. It does not alter unrelated behavior or make an n8n execution claim. |

## Independent checks

| Check | Result |
|---|---|
| Exact commit identity and ancestry | PASS |
| Revised contract SHA-256 | PASS, exact `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6` |
| Focused Content-Encoding test | PASS, 1 passed and 12 skipped |
| Complete automation test file | PASS, 13/13 tests |
| Lint and strict typecheck | PASS |
| Fixed OpenSSL vector | PASS, unchanged body hash and signature |
| Focused source/test/contract assertions | PASS, 20 checks |
| Minimal contract revision check | PASS, five focused added lines |
| `n8n/**` and Reviewer ownership guard | PASS, zero changed paths |
| `git diff --check 5a61e30..5425adc` | PASS |

No application or workflow code was modified by the PM.

## Acceptance status and gate limits

No acceptance-checklist status changes are needed. The existing Convex HTTP/signature rows remain supported by the corrected evidence. Workflow and final Phase 4 rows must not advance while finding 1 remains open.

- Reviewer finding 2: **CLOSED BY PM CONTRACT REAPPROVAL**, pending the Reviewer's independent focused disposition if required by the Lead.
- Reviewer finding 1: **OPEN**.
- n8n Builder next work: **AUTHORIZED FOR FINDING 1 REMEDIATION**.
- Full Phase 4 gate: **ISSUES / IN PROGRESS**.
- Phase 4 may pass only after a deterministic 300/301-second n8n boundary test, regenerated truthful evidence, and focused Reviewer re-review.

## Unresolved decisions

No PM contract ambiguity remains for finding 2. The only material unresolved item in this focused handoff is Reviewer finding 1. This artifact does not close, downgrade, or defer it.
