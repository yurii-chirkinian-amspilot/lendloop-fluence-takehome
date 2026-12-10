PASS

# PM Phase 5 bounded-body contract reapproval — focused retest

Date: 2026-12-10 UTC
Prior PM disposition: `50badefe7cc8f9b7783b4e899e3481f69feaeec9` (**ISSUES**, preserved)
n8n fix commit: `7c2a83cadbc207665c9afd86cb98fd3f560c4e89`
n8n handoff commit and review base: `4da6b9cb008863c4eed6e98c5b233ea4d03ba4c7`
Approved contract SHA-256: `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32`
Decision: **REAPPROVED**; focused Reviewer re-review **AUTHORIZED**

## Disposition

The sole blocker in `orchestration/handoffs/pm-phase5-contract-reapproval.md` is closed for PM contract-gate purposes. The earlier artifact remains the historical record of the failed ordering check; this artifact supersedes only its reapproval and Reviewer-authorization decision after the focused n8n fix.

The actual exported `Verify Raw Event and Sign Write-back` source now performs the shared boundary in the required order:

1. request metadata and strict signing-header grammar;
2. inclusive timestamp freshness;
3. local `AUTOMATION_SHARED_SECRET` configuration check;
4. raw-body acquisition;
5. inclusive 1–65,536-byte check;
6. exact raw-byte SHA-256/HMAC and decoded constant-time comparison;
7. envelope, payload, event pairing, and signed write-back.

No contract wording change was needed. The exact contract blob at `f9d74e5` and the current blob are identical.

## Exact source and order evidence

The independently measured exported-source offsets are strictly increasing:

| Boundary | Offset |
|---|---:|
| Final strict signature-header grammar check | 1638 |
| Freshness | 1903 |
| Configuration | 1968 |
| Raw-body acquisition | 2157 |
| 65,536-byte limit | 2287 |
| Raw-byte hash | 2338 |

Exported verifier source SHA-256:

```text
5689da709ef98ee9a7c41a048cfa5b10d4f637b3a57fb8ed7d835024e7af6b44
```

Borrow workflow SHA-256:

```text
6ab07add3fb35ed7b49142d662aaef0576342a16e7fd9c704d1d6a0368f1a381
```

The workflow change moves only the existing secret-presence check before body access. It does not change the canonical string, exact-byte body hash, HMAC algorithm, constant-time digest comparison, freshness window, schemas, derived IDs, retries, idempotency, or server authority.

## Missing-configuration zero-read proof

`n8n/tests/freshness-boundary.mjs` loads and executes the source directly from the exported workflow. Its missing-configuration case supplies valid fresh header grammar, an empty environment provider, and an independent fail-if-called body accessor.

Independent execution reproduced:

```text
rejectionCode=LENDLOOP_REJECTED:AUTOMATION_NOT_CONFIGURED
rawBodyAccessor=independent fail-if-called sentinel
rawBodyReads=0
```

The regenerated output compared byte-for-byte with `n8n/evidence/freshness-boundary-summary.json`. The same exported source retained exact receiver-observed ±300 acceptance and ±301 rejection with zero rejected-case continuation effects.

## Static and fresh execution evidence

`n8n/tests/static-check.mjs` now enforces strict relative order:

```text
headers < freshness < configuration < body read < body limit < hash
```

It also binds the exported source hash to committed evidence and requires the missing-configuration zero-read result.

The PM independently ran `bash n8n/tests/run-docker-integration.sh` after the fix. The command passed from a fresh isolated volume and proved:

- exact n8n 3.5.6 image and pinned digest;
- two exact workflow imports and two publications;
- daily success, duplicate, retry, and visible terminal-error behavior;
- borrow positive, duplicate, retry-success, terminal, and negative paths;
- stable event IDs, exact signed request bytes, and zero unintended rejected-request effects;
- two daily success rows and one daily error row;
- generated-artifact scan across 67 files with zero active secrets, generated signatures, or retained raw CLI output;
- cleanup to zero env files, transient CLI directories, containers, volumes, networks, and mock listeners.

This fresh execution used `n8n/tests/mock-convex.mjs`. It is import/execution evidence for the local workflow boundary, not hosted Convex-to-real-n8n evidence.

## Contract identity and preserved semantics

| Check | Result |
|---|---|
| Contract SHA-256 | PASS; exact `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32` |
| Contract Git blob from `f9d74e5` to `4da6b9c` | PASS; byte-identical |
| Architecture, Convex source/tests, README, and `.env.example` after `f9d74e5` | PASS; no changed path |
| 65,536-byte boundary | PASS; unchanged inclusive limit and error mapping |
| Raw-byte/HMAC semantics | PASS; unchanged canonicalization, fixed vector, and constant-time comparison |
| Freshness | PASS; unchanged inclusive ±300 window |
| Idempotency and server authority | PASS; no affected implementation path |
| Workflow secret item boundary | PASS; secret remains local and absent from output items/evidence |
| Contract/evidence claims | PASS; committed integration summary labels the contract pending PM reapproval at generation time; this artifact is the approving disposition |

## Independent PM commands

| Check | Result |
|---|---|
| Exact commit identity and direct ancestry | PASS |
| Independent exported-source order/identity assertions | PASS |
| `node n8n/tests/static-check.mjs` | PASS |
| `node n8n/tests/freshness-boundary.mjs` and committed-evidence comparison | PASS; byte-identical |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6 and pinned digest |
| Workflow/evidence JSON parse and five raw-capture hashes | PASS |
| Exact fresh-volume Docker integration | PASS |
| Fresh-run import/publish/status/cleanup assertions | PASS |
| Final Docker and PM scratch cleanup | PASS; all zero |
| Protected contract/architecture/Convex/test/README/env drift | PASS; zero changed paths |

## Reviewer authorization and limits

The Reviewer is **AUTHORIZED** to perform the focused Phase 5 re-review against:

- Developer boundary/setup commits `145710e`, `2c59577`, `07dc5f6`, and `f9d74e5`;
- n8n order-fix/handoff commits `7c2a83c` and `4da6b9c`;
- exact approved contract SHA-256 `197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32`.

Authorization is for independent re-review, not automatic finding closure or Phase 5 acceptance. The Reviewer must independently assess both original Phase 5 findings, including the corrected clean-archive setup path.

- Phase 5 remains **OPEN**.
- Live Clerk/provider/browser remains **BLOCKED**.
- Hosted Convex-to-real-n8n remains **NOT RUN**.
- Account-backed interactive Convex initialization remains **NOT RUN**.
- Phase 6 is not opened by this contract decision.
- No acceptance-checklist state changes are made.

No mock, source, static, anonymous, or local Docker evidence is represented as live external evidence.
