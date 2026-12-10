# Phase 5 final focused re-review

## Verdict

**PASS**

Reviewed candidate head:

```text
75089d21ea401442c28eac1ce40e52e4d18b5269
```

Reviewed remediation commits `145710e`, `2c59577`, `07dc5f6`, `f9d74e5`, `7c2a83c`, and `4da6b9c`, plus PM contract approval `75089d2`. The original Reviewer report remains unchanged at SHA-256 `60f59d54d1104b23720249aa9f7655f60ced0e9352ba9eea37f4a6a71e6b59c6`. The intervening PM ISSUES decision at `50badef` also remains preserved.

Both original Phase 5 findings are closed. No new material issue was found in the touched paths. This candidate may proceed to final QA and integration. Live Clerk/browser evidence remains **BLOCKED**. Hosted Convex-to-real-n8n, the normal account-backed Convex initialization path, and `no-mistakes` remain **NOT RUN** or **NOT AVAILABLE** as detailed below.

## Original finding closure

### Finding 1: Convex read an unbounded body before header and freshness checks

**CLOSED**

The route now enforces the approved order at `convex/automation.ts:514-557`:

1. exact request metadata and absent `Content-Encoding`;
2. strict signing-header grammar;
3. inclusive timestamp freshness;
4. configured `AUTOMATION_SHARED_SECRET`;
5. bounded body streaming;
6. exact raw-byte signature verification;
7. JSON and route validation before effects.

`SIGNED_BODY_MAX_BYTES` is one shared Convex constant with value 65,536 at `convex/automationSigning.ts:6`. `readBoundedRawBody` at `convex/automation.ts:476-506` reads `Request.body` incrementally, rejects a zero-byte body, stops once a chunk would exceed the limit, and does not trust `Content-Length`.

Independent behavior evidence:

- The complete suite passed 35/35 tests. Its route coverage proves missing, malformed, stale, and future headers consume zero bytes on all three routes and produce no activity or notification.
- A temporary Reviewer test supplied valid fresh headers, removed `AUTOMATION_SHARED_SECRET`, and used a counted body stream. The route returned HTTP 500 `{ "code": "AUTOMATION_NOT_CONFIGURED" }` with zero stream reads. The temporary test passed 1/1 and was removed.
- The exact 65,536-byte signed body reached schema validation. A 65,537-byte signed body returned HTTP 413 `BODY_TOO_LARGE` despite a false `Content-Length: 1`. Empty input returned HTTP 400 `EMPTY_BODY`. The complete suite confirms zero effects.

The signed protocol, architecture, Convex code, and n8n boundary now agree on the inclusive 1 through 65,536-byte limit. The approved contract SHA-256 is:

```text
197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32
```

### Finding 2: copied placeholders broke clean Convex initialization

**CLOSED**

`.env.example:6-9` no longer sets `CONVEX_DEPLOYMENT` or `NEXT_PUBLIC_CONVEX_URL`. `README.md:11-49` initializes Convex first, warns against copying `.env.example` over `.env.local`, preserves Convex-generated selections, and separates local Clerk values from backend `convex env set` values.

I executed the documented anonymous path from a fresh `git archive` of candidate head:

1. `npm ci` passed with 513 packages and zero vulnerabilities.
2. `CONVEX_AGENT_MODE=anonymous npx convex init` selected `anonymous:anonymous-agent` and wrote `NEXT_PUBLIC_CONVEX_URL=http://127.0.0.1:3210` to `.env.local`.
3. The three documented backend environment commands succeeded.
4. `CONVEX_AGENT_MODE=anonymous npx convex dev --once` prepared all nine indexes and functions.
5. The generated deployment and client URL remained unchanged after the push.
6. All five tracked files under `convex/_generated/**` matched the clean archive output byte-for-byte.
7. The backend environment listing contained the three documented variable names.
8. The disposable archive and local state were removed.

The normal account-backed `npx convex init` path requires a Convex account and an interactive prompt. It was not executed. The README says this plainly and does not use anonymous setup as evidence for a real Clerk session or live n8n delivery.

## n8n boundary and execution review

The exported `Verify Raw Event and Sign Write-back` node now checks configuration before raw-body acquisition. Independent source offsets were:

```text
headers=1638
freshness=1903
configuration=1968
body-read=2157
body-limit=2287
body-hash=2338
```

The exported source SHA-256 was `5689da709ef98ee9a7c41a048cfa5b10d4f637b3a57fb8ed7d835024e7af6b44`. The executed exported-node test used valid fresh header grammar, an empty environment provider, and a fail-if-called body accessor. It returned `LENDLOOP_REJECTED:AUTOMATION_NOT_CONFIGURED` with `rawBodyReads=0`. Regenerated freshness evidence matched the committed JSON byte-for-byte.

The same exported node retained:

- exact raw buffer hashing before JSON parsing;
- the six-line canonical string bound to `POST /webhook/lendloop-borrow-request`;
- HMAC SHA-256 with lowercase hexadecimal encoding;
- decoded constant-time digest comparison;
- inclusive receiver-observed acceptance at minus and plus 300 seconds;
- rejection at minus and plus 301 seconds with zero downstream effects;
- the 1 through 65,536-byte body boundary;
- no secret in output items or workflow JSON.

A fresh isolated Docker run at n8n 3.5.6 passed. It imported and published both workflows, exercised daily and borrow positive, duplicate, retry, terminal, and rejection paths, and recorded 19 validly signed mock-boundary requests. Expected effects were exactly two borrow notifications and one reminder. Rejected requests created zero unintended effects. Two successful and one failed daily execution rows remained visible during the run. The harness used `n8n/tests/mock-convex.mjs`; this is not hosted Convex-to-real-n8n evidence.

## Full verification

| Check | Result |
|---|---|
| Candidate ancestry and `git diff --check` | PASS |
| Original Reviewer report identity | PASS, unchanged SHA-256 `60f59d54d1104b23720249aa9f7655f60ced0e9352ba9eea37f4a6a71e6b59c6` |
| `npm ci` | PASS, 513 installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS, 3 files and 35/35 tests |
| Temporary Convex missing-configuration zero-read test | PASS, 1/1, then removed |
| `npm run build` | PASS, nine application routes and proxy |
| `npm audit --audit-level=high` | PASS, 0 vulnerabilities |
| Contract hash and fixed HMAC vector | PASS |
| `node n8n/tests/static-check.mjs` | PASS |
| Exported-node freshness and missing-configuration execution | PASS, regenerated evidence byte-identical |
| `bash n8n/tests/version-check.sh` | PASS, n8n 3.5.6 and pinned image digest |
| `bash n8n/tests/run-docker-integration.sh` | PASS, fresh import, publish, execution, and cleanup |
| Clean-archive anonymous README setup | PASS, nine indexes and 5/5 generated files identical |
| Tracked, history, and workflow secret scans | PASS, zero high-confidence findings |
| Final containers, volumes, networks, listeners, env files, and scratch | PASS, zero residue |
| `no-mistakes` | NOT AVAILABLE, no executable or repository configuration found |

## AI-slop assessment

No material AI-slop was introduced. The fix adds one shared byte limit, one bounded reader, and a split between header prevalidation and raw-body HMAC verification. It does not add a service layer, dependency, provider abstraction, dead feature, broad application `any`, ignored required error, or fake live claim.

The recurring boundary-order mistake now has both behavior checks and a static exported-source order check. The behavior checks prove zero body reads and zero effects. The static check provides an early error if a later workflow edit moves configuration after body access. This is proportional to a security contract shared across source and exported workflow JSON.

## Remaining evidence limits

- **BLOCKED:** Live Clerk/provider/browser flows. No provider credentials or browser trace were supplied.
- **NOT RUN:** Hosted Convex-to-real-n8n integration. Docker used the documented mock Convex boundary.
- **NOT RUN:** Interactive account-backed Convex initialization. The credential-free anonymous path passed, and the README distinguishes it.
- **PENDING:** Phase 6 production notes, agent-process report, final checklist updates, and handover verification.
- **NOT AVAILABLE:** `no-mistakes` was not installed or configured and is not marked PASS.

## Gate recommendation

**PASS the focused Phase 5 Reviewer gate.** Both original findings are closed at candidate head `75089d2`. Final QA may run against this exact candidate. Keep the external limits above unchanged unless new live evidence is produced.
