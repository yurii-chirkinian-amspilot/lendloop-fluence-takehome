ISSUES

# PM Phase 5 bounded-body contract reapproval

Date: 2026-12-10 UTC
Review base: `f9d74e5ce96493596e56082cf0a89a63191ed2f1`
Candidate contract SHA-256: `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32`
Decision: **NOT REAPPROVED**; focused Reviewer gate **NOT AUTHORIZED**

## Scope

Reviewed exact direct-parent commits:

- `145710e69089da7e9a92d2649b270c48f21cf585` — bounded Convex signed-body implementation, tests, architecture, and contract candidate;
- `2c59577495d8cb2b07c04d482dae02b0764eb5f0` — clean Convex setup documentation and placeholder correction;
- `07dc5f6e3b5a1ad229d74d6da29fc295c99c7608` — Developer Phase 5 handoff and append-only audit;
- `f9d74e5ce96493596e56082cf0a89a63191ed2f1` — final Convex/n8n boundary wording and submitted contract hash.

The source Reviewer finding remains `docs/reviews/phase5-final-review.md` at `eb4e571`. This decision does not modify that report, implementation, workflow exports, tests, QA evidence, acceptance checklist, or task board.

## Blocking issue

### ISSUES — n8n reads the raw body before the required configuration check

The revised architecture and candidate contract define one fixed order:

1. metadata and `Content-Encoding`;
2. signing-header grammar;
3. freshness;
4. configured shared secret;
5. bounded raw-body acquisition;
6. exact-byte hash/HMAC and constant-time comparison;
7. envelope, payload, derived ID, duplicate-first, and authoritative state.

They also state that steps 1–4 perform no application body read.

Convex matches that order. In `verifiedEnvelope`, the source positions are metadata, `Content-Encoding`, `prevalidateSigningHeaders`, `process.env.AUTOMATION_SHARED_SECRET`, `readBoundedRawBody`, signature verification, and JSON parsing.

The unchanged n8n borrow verifier does not match it. Its exported Code node executes:

```text
header grammar -> freshness -> getBinaryDataBuffer -> size check -> $env.AUTOMATION_SHARED_SECRET
```

The independent source-order probe found these relevant offsets in the exported source:

```text
freshness=1907
body-read=2018
body-limit=2148
configuration=2200
hash=2355
```

Therefore a request with valid/fresh signing-header grammar but missing n8n configuration reaches raw-body acquisition before `AUTOMATION_NOT_CONFIGURED`. This contradicts verification step 4, the explicit no-body-read statement for steps 1–4, and the requested mutually consistent boundary.

`node n8n/tests/static-check.mjs` passes because it asserts the presence of the 65,536-byte limit but does not assert configuration-before-body ordering. The new Convex behavior tests likewise cannot prove the unchanged n8n ordering.

**Smallest acceptable fix, owned by the n8n Builder:**

1. Move the n8n `AUTOMATION_SHARED_SECRET` presence check before `getBinaryDataBuffer`.
2. Add an exported-node behavior check proving missing configuration does not invoke the raw-body accessor.
3. Add a static relative-order assertion so header grammar, freshness, and configuration all precede raw-body acquisition and size checking.
4. Regenerate any exported-source identity evidence affected by the workflow change and rerun the required import/execution checks without making a hosted Convex claim.
5. Return the same candidate contract hash for PM review if the contract text remains byte-identical; otherwise submit the new exact hash.

Until that fix exists, the candidate contract is not approved for Reviewer reliance.

## Points that pass focused review

| Point | Result |
|---|---|
| Candidate contract identity | PASS; exact SHA-256 `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32` |
| Commit identity and direct ancestry | PASS; exact four commits above |
| Convex verification order | PASS; metadata/header/freshness/configuration precede `readBoundedRawBody` |
| Convex body limit | PASS; exact inclusive 1–65,536-byte stream boundary; no `Content-Length` trust |
| Convex body errors | PASS; `EMPTY_BODY` and `INVALID_BODY` return 400; `BODY_TOO_LARGE` returns 413 |
| n8n body limit/error mapping | PASS in isolation; zero, acquisition failure, and over 65,536 map to `LENDLOOP_REJECTED:INVALID_REQUEST` |
| Exact raw-byte semantics | PASS; accepted Convex stream chunks are copied and concatenated in order, then the same bytes are hashed and parsed |
| HMAC semantics | PASS; six-line canonical string, exact body SHA-256, lowercase HMAC, and constant-time 32-byte comparison remain unchanged |
| Freshness | PASS in Convex and n8n; inclusive ±300 behavior is unchanged |
| Idempotency and authority | PASS by unchanged scope; derived IDs, duplicate-first transactions, and authoritative state code were not altered |
| Fixed public vector | PASS; 117-byte hash and HMAC reproduce unchanged |
| Workflow/evidence drift in submitted commits | PASS; no `n8n/workflows/**` or `n8n/evidence/**` path changed |
| Shared fixed order | **ISSUES**; n8n configuration check occurs after body acquisition/limit |

The distinction between Convex body errors and n8n workflow errors is exact and truthful: Convex returns narrow HTTP codes, while n8n throws `LENDLOOP_REJECTED:INVALID_REQUEST` for body acquisition/size failures. The issue is ordering, not the 65,536-byte ceiling or error mapping.

## README and environment setup finding

The `2c59577` setup change is outside the signed protocol and does not alter the contract hash, HMAC, routes, payloads, event IDs, or retry behavior.

Focused source inspection passes:

- `.env.example` no longer assigns `CONVEX_DEPLOYMENT` or `NEXT_PUBLIC_CONVEX_URL`;
- README runs `npx convex init` before users add Clerk placeholders;
- README explicitly says not to overwrite Convex-generated `.env.local` values;
- backend values use `convex env set` after deployment selection;
- the normal account-backed path is explicitly described as intended but not executed;
- the anonymous path is limited to push/codegen/index evidence and explicitly does not claim a real Clerk session or live n8n delivery.

This wording is truthful. The Reviewer must still independently rerun the corrected clean-archive path before closing Finding 2; this PM contract decision is not that execution evidence.

## Independent focused checks

| Check | Result |
|---|---|
| Focused Convex prevalidation/body-boundary tests | PASS; 2 passed, 13 skipped |
| Complete automation test file | PASS; 15/15 |
| Strict TypeScript | PASS |
| n8n static check | PASS, but lacks the blocking relative-order assertion |
| Candidate contract SHA-256 and OpenSSL fixed vector | PASS |
| Convex source-order/body-error assertions | PASS |
| Architecture/contract 65,536-byte wording and stated order | PASS |
| n8n exported-source shared-order assertion | **FAIL**, configuration follows body read/limit |
| README/env truthfulness assertions | PASS |
| Workflow/evidence/Reviewer/QA/checklist/task-board drift guard | PASS; zero changed paths |
| `git diff --check eb4e571..f9d74e5` | PASS |

## Authorization, phase state, and external limits

- Candidate contract reapproval: **ISSUES / NOT APPROVED**.
- Reviewer authorization for the final focused Phase 5 re-review: **NOT AUTHORIZED** until the n8n order mismatch is corrected and PM approves an exact contract identity.
- Phase 5: **OPEN**.
- Live Clerk/provider/browser evidence: unchanged **BLOCKED**.
- Hosted Convex-to-real-n8n: unchanged **NOT RUN**.
- Account-backed interactive Convex initialization: unchanged **NOT RUN**.
- Phase 6 handover: not opened by this artifact.

No acceptance-checklist state changes are made. No mock, static, anonymous, or source evidence is promoted to live evidence.
