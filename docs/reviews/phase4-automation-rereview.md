# Phase 4 automation focused re-review

## Verdict

**ISSUES**

Reviewed exact remediation commits:

- `6f7ee16a655544409bac4796df5d3e8454e7d512`
- `5425adc77646cd9bedac476776fdc73c1504e6b4`
- `ca36f85cd0301ef8ebf57b19e28830a4662d918c`
- `f866742e29ece365ea35378c5cd8cecad632a9f6`
- `6e25a8f8b18f44e51a09b531ffcd081ba4c2687a`
- `d07e64a5ac223889f7d85e63eb754a45bb9aeb4e`

Both original Phase 4 findings are **CLOSED**. The revised Content-Encoding boundary is approved and correctly enforced, and the n8n freshness remediation now proves the exact receiver-observed boundary independently of Docker scheduling. The exact fresh-volume Docker harness also passes.

A newly observed timing race in the touched Convex HTTP regression test makes the required automation gate nondeterministic. It produced one real failure and then passed unchanged on rerun. Phase 4 therefore remains **ISSUES** and must not proceed to QA yet.

The original report remains unchanged at commit `5a61e30d6b03b0df05a9ff8dfb424215f23c9a1e`, SHA-256 `aff0f1eb385d1c26539f1f43cf6ca8f973244fb9b2545f93ec84e8485414edd7`.

## Original finding closure

| Original finding | Status | Independent disposition |
|---|---|---|
| Fresh Docker harness races at future 301 seconds | **CLOSED** | The focused test executes the actual exported Code-node source under a fixed receiver clock and proves receiver deltas `+300`, `-300`, `+301`, and `-301`. Docker now honestly labels only sender offsets `-3600` and `+3600`, claims no receiver-observed offset, and produces no write-back or mock effect for either case. The exact fresh-volume harness passed. |
| Convex accepts `Content-Encoding` | **CLOSED** | The shared guard rejects header presence case-insensitively before `arrayBuffer()`, hashing, parsing, query, or mutation. Focused route behavior passed for `identity`, `gzip`, `br`, three header-name casings, all three routes, no effects, and successful no-header controls. The PM-approved revised contract hash reproduces exactly. |

## New finding

### MEDIUM: the Convex HTTP route regression test repeats the same future-301 timing race

**File:** `tests/automation.test.ts:279`, `tests/automation.test.ts:291-295`.

The route test captures `now` once, performs several requests, and later sends a signed timestamp of `now + 301`. If the receiver clock crosses one Unix-second boundary first, its observed difference is exactly 300 seconds, which the contract correctly accepts.

Independent reproduction:

```bash
npx vitest run tests/automation.test.ts --reporter=verbose
```

Result on the first full focused-file run:

```text
FAIL tests/automation.test.ts > signed automation HTTP routes > rejects unsigned, malformed, stale, future, reserialized, and mismatched envelopes
AssertionError: expected 200 to be 401
at tests/automation.test.ts:295
Tests 1 failed | 12 passed
```

The same isolated test passed unchanged immediately afterward, and the later repository-wide `npm test` passed 33/33. That fail/pass sequence confirms nondeterminism rather than a production freshness defect. The fixed-time signing test and the exported n8n Code-node test independently show that receiver-observed 300 is accepted and 301 is rejected.

**Violated requirement:** required regression gates must be reproducible; acceptance evidence must describe receiver-observed freshness rather than a sender-created offset.

**Smallest fix:** make this HTTP test's receiver clock deterministic. Alternatively, use safely beyond-window timestamps in this broad route rejection test because exact 300/301 behavior is already covered by the fixed-time signing test. Do not change the inclusive production comparison.

## Content-Encoding and revised contract review

- Independent SHA-256 of `orchestration/handoffs/developer-phase4-automation-contract.md` is `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6`, exactly matching the PM reapproval.
- The revision adds only the no-Content-Encoding rule, verification order, narrow error code, and matching test evidence; canonical signing, routes, payloads, event identities, authority, and retries are unchanged.
- `convex/automation.ts:479` uses `request.headers.has("content-encoding")`, so Fetch header-name normalization covers mixed casing and even an empty value.
- The guard returns HTTP 400 with only `CONTENT_ENCODING_NOT_ALLOWED`.
- It precedes `request.arrayBuffer()` at line 497. All three actions call the shared verifier before their first query or mutation.
- The focused route test passed one test with 12 skipped. It exercised `Content-Encoding: identity`, lowercase `content-encoding: gzip`, uppercase `CONTENT-ENCODING: br`, each on all three routes. The database snapshot was unchanged after all encoded requests.
- Valid signed requests without the header returned 200 on all three routes; only the two expected write-backs created notifications and inbound activities.

No encoded-request bypass or pre-verification side effect remains.

## Deterministic n8n freshness review

`n8n/tests/freshness-boundary.mjs` parses `n8n/workflows/borrow-request-notification.json`, uniquely selects `Verify Raw Event and Sign Write-back`, and constructs an `AsyncFunction` from that node's `parameters.jsCode`. The independently calculated exported-source SHA-256 is:

```text
b0652b937908450b24e1e7f3aa0e9f9f4f853b01266bc86eb6239399808c0259
```

That hash matches both committed summaries. Regenerating the focused summary produced a byte-identical file.

The harness injects a `Date` whose `now()` is fixed at Unix second `1735689600`. Each case constructs compact raw UTF-8 bytes, hashes those exact bytes, signs the correct path and stable event ID with valid HMAC-SHA256, and supplies the same bytes through `getBinaryDataBuffer`. The actual exported verifier produced:

- receiver-observed past 300: accepted;
- receiver-observed future 300: accepted;
- receiver-observed past 301: rejected with `STALE_TIMESTAMP`;
- receiver-observed future 301: rejected with `STALE_TIMESTAMP`.

The focused `downstreamEffects` count is a continuation probe, not a value copied from the expected result: it increments only after the exported source returns a one-item output; either rejection throws before that continuation. It does not claim a real HTTP write-back. Real effect accounting remains in Docker, where the mock's request log and stored effect sets independently showed no call and no effect for either safely beyond-window event.

The Docker cases are now truthfully limited to sender-created offsets of `-3600` and `+3600` seconds with `receiverObservedOffsetClaimed: false`. Both returned 500, neither event ID appeared among write-back requests, and the only borrow effects were the expected positive and retry-success IDs.

## Docker, evidence, retry, and cleanup review

Exact command:

```bash
bash n8n/tests/run-docker-integration.sh
```

It passed from a fresh isolated volume in 74 seconds. Independent inspection confirmed:

- both workflows imported and both were published;
- daily executions recorded two successes and one visible error;
- scan retry, reminder retry, duplicate, borrow retry, and both terminal paths executed;
- borrow retry and terminal write-back each made exactly three attempts;
- reminder first success used three attempts, the duplicate made one later no-op attempt, and terminal reminder made three attempts;
- every captured write-back signature was valid;
- the `-3600` and `+3600` events made zero write-back attempts and caused zero unintended effects;
- terminal webhook failure was present in service logs;
- no generated secret appeared in logs, execution payload data, sanitized evidence, tracked files, or history; no signature appeared in service logs;
- all five committed raw captures match their recorded byte lengths and SHA-256 hashes and have no final newline;
- focused evidence is identical to the focused object embedded in the integration summary;
- evidence and workflow JSON parse successfully;
- the summary explicitly withholds live Convex, Clerk, and production claims.

After inspection, all generated `.tmp` evidence and secret files were removed. Final checks found zero review containers, volumes, networks, mock listeners, or scratch files.

## Independent command evidence

| Check | Result |
|---|---|
| Commit ancestry, scope, original-report preservation, `git diff --check` | PASS |
| Revised PM-approved contract SHA-256 | PASS; exact `23ecae62...55ca6` |
| `npm ci` | PASS; 513 installed, 514 audited, 0 vulnerabilities |
| Focused Content-Encoding route test | PASS; 1 passed, 12 skipped |
| Full `tests/automation.test.ts` first run | **FAIL; 12 passed, 1 timing-dependent failure at line 295** |
| Immediate isolated rerun of failed route test | PASS; confirms flake |
| `node n8n/tests/freshness-boundary.mjs` plus regenerated-evidence comparison | PASS; byte-identical |
| Independent exported Code-node source hash/delta checks | PASS |
| `node n8n/tests/static-check.mjs` | PASS |
| `bash n8n/tests/version-check.sh` | PASS; n8n 3.5.6 and pinned digest |
| Exact fresh-volume Docker harness | PASS; import, publish, execution, evidence, cleanup |
| Committed raw capture bytes/hashes/final-newline checks | PASS; 5/5 |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| Later repository-wide `npm test` | PASS; 3 files, 33/33 tests |
| `npm run build` | PASS; nine routes and proxy |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| Tracked/history high-signal secret scans and workflow credential scan | PASS; zero findings |
| Final Docker/listener/scratch cleanup | PASS; all zero |

## AI-slop scan

The fixes are narrow and proportional. The Convex change is one shared pre-body guard. The n8n fix executes the actual exported source rather than a copied helper, separates exact receiver-boundary evidence from safely beyond-window network evidence, and avoids fake live-integration claims. The evidence sanitizer is tied to fresh raw artifacts and the harness verifies cleanup before recording it.

The synthetic focused `downstreamEffects` name could be mistaken for an external HTTP effect, but its implementation is a legitimate post-return continuation probe and the README limits the Docker and focused claims. No material issue results from that wording. The only material slop found is the unchanged wall-clock `now + 301` route assertion identified above.

`no-mistakes` remains unavailable and was not run.

## Phase 4 gate recommendation

**DO NOT PROCEED TO QA.** Both original findings are closed, but the newly reproduced flaky Convex route regression must be made deterministic and the automation tests rerun before Phase 4 can pass.
