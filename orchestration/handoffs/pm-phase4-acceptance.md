PASS

# PM Phase 4 final acceptance

Date: 2026-12-10 UTC
Final reviewed head: `9d5764a68868a26f728f8bc8151c2d03b9a104cd`
Decision: executable Phase 4 automation scope **PASS**; Phase 5 **MAY OPEN**

## Status

- **PASS:** The executable Phase 4 automation scope has complete evidence for both imported workflows, signed boundaries, exact freshness behavior, idempotency, bounded retries, visible failures, secret handling, and Docker cleanup.
- **ISSUES:** No material executable Phase 4 issue remains. The preserved issue reports are historical evidence and their fixes/retests are part of this decision.
- **BLOCKED:** All 22 live Clerk/provider/browser rows remain `BLOCKED: LIVE CLERK/BROWSER`.
- **NOT RUN:** A hosted Convex deployment calling a real imported n8n instance was not run. Docker execution used the explicit test-only mock Convex HTTP boundary. This decision does not convert that evidence into live or production evidence.

Phase 5 may open for the final quality gate. Opening Phase 5 does not clear browser blockers, satisfy hosted end-to-end execution, or pass the final repository/handover gate.

## Exact approved contract and final identities

| Artifact | Accepted identity |
|---|---|
| Revised automation contract | `orchestration/handoffs/developer-phase4-automation-contract.md` |
| Revised contract reapproval base | `5425adc77646cd9bedac476776fdc73c1504e6b4` |
| Revised contract SHA-256 | `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6` |
| Convex automation source SHA-256 | `e443af1b3e7c799662d8f5eb60dd48be44e46d634ecdf20aaf6807f91b688360` |
| Borrow workflow SHA-256 | `677689b44bcd09ca14c78237f889f03418196422d3aef8416b407c7b495429bd` |
| Daily workflow SHA-256 | `9611f3680ea17d199798683532eb55b159c83dc2bcd018ae1e7619664d565256` |
| Integration summary SHA-256 | `fcb74936d47a7507ec9c2bf7878ebf9d4cbbd9c65aaeb21a18bf916396061642` |
| Freshness summary SHA-256 | `c840a10a25f17dca5adb63187c48db4ad78e3d91fd48b4368af2695bc48a94af` |
| Full committed evidence-tree SHA-256 identity | `0a32bea9b985d7cd6cf3ba18fda0f84a0024774b4098158a3dab745482c187e6` |
| Exported borrow verifier source SHA-256 | `c82a9e7bfb35d194e7c75045d2fb3d5d072f51c6b7d15dc236c1867b276eda80` |
| n8n runtime | `3.5.6` |
| Pinned n8n image digest | `sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03` |

The final exports contain three borrow nodes and seven daily nodes, no Set node, no `_automationSecret`, no credential object, and three signing Code nodes that read `$env.AUTOMATION_SHARED_SECRET` locally. The signing nodes expose only the exact raw `body` and required downstream headers.

## Preserved issues, fixes, and dispositions

| Chain point | Exact commit | Disposition |
|---|---|---|
| Initial Reviewer report | `5a61e30d6b03b0df05a9ff8dfb424215f23c9a1e` | **ISSUES:** nondeterministic future-301 Docker evidence and missing Convex `Content-Encoding` rejection. Preserved. |
| Convex encoded-request fix | `6f7ee16a655544409bac4796df5d3e8454e7d512` | Added shared pre-body-read rejection and all-route no-effect tests. |
| Revised Developer handoff | `5425adc77646cd9bedac476776fdc73c1504e6b4` | Published the revised contract identity. |
| PM contract reapproval | `ca36f85cd0301ef8ebf57b19e28830a4662d918c` | Approved exact revised hash; kept freshness finding open. |
| Deterministic n8n freshness fix | `f866742e29ece365ea35378c5cd8cecad632a9f6` | Executed actual exported verifier source under a fixed receiver clock; Docker cases moved safely beyond the window. |
| n8n fix handoff/audit | `6e25a8f8b18f44e51a09b531ffcd081ba4c2687a`, `d07e64a5ac223889f7d85e63eb754a45bb9aeb4e` | Recorded exact workflow/evidence and truthful mock limits. |
| Reviewer focused re-review | `785fd9e466cac38859735cfeb257e5f6804b2206` | Closed both original findings but reported a separate flaky broad Convex route test. |
| Convex regression-test fix/handoff | `c484296adebff6d7d5235fa7e286df3b482b423a`, `541ff0cd1ed2d42e889f5dc8ff54430e57e798d5` | Replaced wall-clock ±301 claims with safely beyond-window rejection and explicit zero effects; production behavior unchanged. |
| Reviewer final re-review | `bdee29df00de1b63b4878aa52a465d34dab652f8` | **PASS:** regression flake closed; Phase 4 authorized for QA. |
| Independent QA report | `ba55cfcd675ceca50dfe897e8e370017bc006b47` | **ISSUES:** QA-4-01 found runtime secret/signature retention in ignored harness evidence. |
| QA-4-01 implementation fix | `cbfb647968c898f892d45f8f25d031a48535f952` | Removed secret item fields and raw CLI retention; added complete generated-artifact and cleanup guards. |
| QA-4-01 handoff/audit | `3c0419b418d1b86a1bc452bce290c150d1e239f4`, `25956769b76d03b8221c104ef2566538ee0ee3b0` | Preserved limits and exact remediation evidence. |
| Independent QA retest | `c582fd8655bbfb879f2d2e3adefb1d8ce96d76d0` | **PASS:** QA-4-01 closed; fresh-volume success and controlled-failure cleanup passed. QA-4-02 documented as a low, non-gating README mismatch. |
| QA-4-02 documentation correction | `9d5764a68868a26f728f8bc8151c2d03b9a104cd` | Corrected `rawBody` to the exported `$json.body` field. Only `n8n/README.md` and append-only audit changed after QA closure. |

The commits above form a preserved direct-parent chain. No report was rewritten to hide an earlier failure.

## Accepted executable evidence

- Both exact workflow exports parse, imported into a fresh isolated n8n volume, published under n8n 3.5.6, and executed through required positive, duplicate, retry, terminal, and negative paths.
- The borrow workflow processed pending execution through real imported n8n. Actual exported-node checks covered pending, approved, declined, and returned mappings. Convex behavior tests prove stable source events and server-derived lender/borrower recipients.
- The daily workflow executed scan retry, two-loan mapping, reminder retry, duplicate no-op, and terminal failure paths. Its imported schedule is `0 0 * * *` in UTC.
- Fixed HMAC vectors, exact raw bytes, bad/unsigned/tampered requests, strict schemas, header/body equality, no `Content-Encoding`, and both signing directions were exercised.
- Receiver-observed ±300 seconds is accepted and ±301 seconds is rejected by the actual exported verifier source under a controlled clock. Rejected cases have zero continuation effects.
- Convex tests prove alternate-ID rejection, duplicate-first behavior, concurrent first-call safety, invalid-first no reservation, and successful retries after mutable state changes.
- Required HTTP nodes make at most three attempts, stop on terminal errors, and leave visible HTTP, CLI-status, SQLite-status, or service-log evidence without saved execution payloads.
- QA's exact fresh-volume run found two daily success rows, one daily error row, stable same-ID retries, two borrow effects, one reminder effect, and no unintended rejected-request effect.
- QA-4-01 retest scanned all retained success artifacts and a controlled exit-42 failure run. Active test secrets, encryption keys, signatures, raw CLI outputs, env files, transient directories, containers, volumes, networks, and listeners all reached zero as specified.
- Five committed raw captures independently match their recorded byte lengths and SHA-256 values and have no final newline.

## PM targeted no-drift checks at final head

The PM did not rerun the expensive Docker integration because QA had just run the exact fresh-volume success and controlled-failure paths, and the final post-QA commit changed documentation/audit only. Instead, the final identities and affected boundaries were checked directly:

| Check | Result |
|---|---|
| Exact head, direct-parent chain, and contract hash | PASS |
| `c582fd8..9d5764a` implementation/workflow/test/evidence drift | PASS; zero changed paths |
| Final workflow/source/evidence SHA-256 identities | PASS; exact values above, including independently reproduced full evidence-tree identity |
| Workflow/evidence JSON and five raw-capture byte/hash checks | PASS |
| `node n8n/tests/static-check.mjs` | PASS |
| `node n8n/tests/freshness-boundary.mjs` compared byte-for-byte with committed summary | PASS |
| Focused rejection plus `Content-Encoding` route tests | PASS; 2 passed, 11 skipped |
| Focused borrow/reminder idempotency tests | PASS; 2 passed, 11 skipped |
| QA-4-02 wording against exported HTTP body expression | PASS; both use `$json.body` |
| `git diff --check bdee29d..9d5764a` | PASS |

No feature code, workflow, test, evidence, QA report, Reviewer report, contract, or task-board file was changed by this PM decision.

## Acceptance checklist update

`docs/acceptance-checklist.md` now marks only rows with complete executable evidence:

- `S-05`;
- `N8N-B-01` through `N8N-B-05`, with `N8N-B-03` explicitly bounded as hosted Convex-to-real-n8n **NOT RUN**;
- `N8N-D-01` through `N8N-D-05`;
- `SEC-01` through `SEC-10`;
- `REL-01` through `REL-04` (the first two were already passed);
- `DEL-02`, `DEL-03`, `DEL-04`, and `DEL-10`.

Final checklist state after this decision: 45 plain `PASS`, one bounded executable-contract `PASS`, 22 `BLOCKED: LIVE CLERK/BROWSER`, 12 `PLANNED`, and one optional nonblocking row. `N8N-B-06` remains planned because its browser/network evidence is not complete.

## Progression decision and limits

**Phase 5 may open.** The Phase 4 gate in the master brief is satisfied: both JSON files parse and import, positive/negative HMAC paths run, duplicate write-back behavior has evidence, failures are visible, and secret scans cover exports, tracked/history content, and generated runtime evidence.

Phase 5 must preserve these limits:

1. Do not change any live Clerk/browser row from `BLOCKED` without genuine provider-backed browser evidence.
2. Do not describe the mock Convex Docker boundary as a hosted Convex-to-real-n8n run.
3. Do not claim a production deployment or public tunnel.
4. Retain the complete issues/fixes/retests chain in final reporting.
5. The final quality and handover rows remain subject to Phase 5/6 evidence; this Phase 4 acceptance is not final product acceptance.
