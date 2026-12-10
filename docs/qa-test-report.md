# Phase 3 QA test report

## Result

**ISSUES** — tested commits `218b8b1`, `1f13243`, and handoff `0290112` on branch `agent/qa`. The committed backend suite and independent adversarial checks pass, but one valid borrowing path is absent from the UI. Live Clerk/Convex browser execution is blocked by missing development-provider credentials and unavailable browser automation; it is not marked PASS.

Date: 2026-12-10 UTC

## Scope and method

This report converts the non-automation requirements in `docs/acceptance-checklist.md` into Phase 3 checks. It covers the public/authentication boundary, listing and catalog behavior, borrowing dates/conflicts/transitions, exact admin powers, recipient-scoped notifications, direct unauthorized/forged calls, build/startup reproducibility, and basic responsive structure. Phase 4 HMAC endpoints and n8n workflows do not exist at these commits and are outside this Phase 3 result.

Behavior was checked through the committed Convex tests plus four independent temporary adversarial tests. The temporary file was removed after execution. Source assertions establish that required routes, labels, query bindings, and a mobile breakpoint exist; they are not substituted for live browser evidence.

## Environment and tested identity

| Item | Evidence |
|---|---|
| Working tree | `/Users/yuriy/Desktop/Fluence_LendLoop-worktrees/qa`, branch `agent/qa` |
| Exact HEAD | `0290112b4bbd81baa19bb11f0147423debabc396` |
| Required ancestry | `218b8b1` and `1f13243` are ancestors; all identity checks exited 0 |
| Runtime | Node `v24.11.0`, npm `11.6.1` |
| Provider variables | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`, and `CLERK_JWT_ISSUER_DOMAIN` all missing; `.env` and `.env.local` absent |
| Browser automation | No Playwright, `@playwright/test`, Puppeteer, Chromium, Chrome, or equivalent executable available |

## Executed command evidence

| Check | Command | Result |
|---|---|---|
| Lockfile install | `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| Lint | `npm run lint` | PASS, exit 0 |
| Strict TypeScript | `npm run typecheck` | PASS, exit 0; repository `tsconfig.json` has `strict: true` and `noUncheckedIndexedAccess: true` |
| All committed tests | `npm test` | PASS, exit 0; 2 files, 19/19 tests |
| Production build | `npm run build` | PASS, exit 0; nine App Router routes and Clerk proxy compiled |
| Dependency audit | `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Independent adversarial tests | `npx vitest run tests/qa-adversarial.test.ts` | PASS, exit 0; 1 file, 4/4 tests; temporary file then removed |
| Static UI contract assertions | one-off Node source assertion script | PASS, exit 0; 14/14 checks (brand, tagline, exact sign-in label, Clerk component, Convex query bindings, required views/admin actions, mobile breakpoint) |
| Anonymous Convex setup | `CONVEX_AGENT_MODE=anonymous npx convex init` then `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://placeholder.clerk.accounts.dev` | PASS, exit 0; disposable local deployment only |
| Convex push/codegen | `CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck disable` | PASS, exit 0; functions ready and all nine schema indexes added |
| Generated consistency | SHA-256 before/after the anonymous push plus `diff -u` | PASS, exit 0; all five generated files byte-identical |
| Extra data probe | `CONVEX_AGENT_MODE=anonymous npx convex data --limit 1` after `dev --once` | Expectedly unavailable, exit 1: the one-shot local backend had stopped; no live-data claim is made |
| Documented frontend startup | `npm run dev -- --hostname 127.0.0.1 --port 3100`, then `GET /` | Server became ready in 445 ms; request returned HTTP 500 because Clerk keys were missing |
| Secret/residue guard | tracked credential-pattern scan; `.env`, `.env.local`, `.convex`, and generated instruction-file checks | PASS; zero tracked key-pattern matches and no disposable runtime residue after cleanup |
| Product-code guard | `git diff --name-only 0290112 -- app components convex tests package.json package-lock.json next.config.ts proxy.ts` | PASS; no product or test changes retained |

`convex init` and `next dev` generated local instruction/config residue. QA restored tracked files and removed `.convex`, `.env.local`, and `CLAUDE.md`; the final product-code diff was empty.

## Independent adversarial coverage

The removed temporary suite proved these observable behaviors independently of the committed tests:

1. A request containing forged `borrowerProfileId`, `ownerProfileId`, and `status` fields is rejected and inserts no loan.
2. Anonymous protected catalog/request/notification reads and a normal user's direct admin all-loans query are rejected.
3. A notification fixture is visible only to its exact recipient, not the owner or an unrelated user.
4. Convex correctly accepts a future request after a currently active, non-overdue loan ends, while reporting the tool's current availability as false. This check exposes finding QA-3-01 in the UI.

The committed 19-test suite additionally passed owner-only listing edit/delete, profile defaults and concurrency, exact public projection, user/admin denials, admin remove/list/trust powers, strict UTC date validation, inclusive conflicts, overdue blocking, approval conflict recheck, controlled terminal transitions, owner-only return, scoped My/Incoming views, and notification isolation.

## Findings

### QA-3-01 — Medium — UI hides a valid future borrowing path

**Requirement:** `AC-LOAN-01`, `APP-04`, and the PRD availability contract allow a request for another user's active tool when the proposed inclusive range does not conflict with an approved loan. Current availability and requested-range availability are distinct.

**Location:** `app/dashboard/page.tsx:75`

**Steps to reproduce:**

1. Create a tool owned by user A.
2. Give it an approved, unreturned loan active today and ending in two days.
3. Sign in as user B and open **All tools**.
4. Observe that the tool is shown as `unavailable` and has no **Request to borrow** form.
5. Attempt the same request directly through `loans.request` for dates beginning one day after the active loan ends.

**Expected:** User B can enter the later, nonconflicting date range. Convex remains responsible for accepting or rejecting the range.

**Actual:** The UI renders the request form only when `tool.available` is true (`!tool.isOwner && tool.available`). The backend accepts the valid future request, but the supported UI cannot initiate it.

**Evidence:** Independent temporary test “backend accepts a nonconflicting future request while current availability is false” passed; source line `app/dashboard/page.tsx:75` gates the form on current availability.

**Smallest acceptable fix:** Show the date-range request form for every active tool not owned by the current user, including tools unavailable today. Keep the server-side range conflict checks authoritative. Re-test current-loan/future-range, overlap rejection, own-tool hiding, and responsive layout.

## Browser and manual status

No browser screenshots or traces were produced. Two prerequisites were independently absent:

1. Valid development Clerk and Convex integration values were not supplied. The public request reached a ready Next.js dev server but returned HTTP 500 with `@clerk/nextjs: Clerk keys are missing from your environment.` A placeholder anonymous Convex issuer is sufficient for push/codegen, not for a real Clerk JWT session.
2. No browser automation package or browser executable was installed. QA did not add one merely to simulate unavailable provider credentials.

Therefore the visual public page, Clerk redirect/session, browser CRUD/filter/My views, browser admin path, and desktop/mobile usability remain **BLOCKED**, not PASS. Static source checks passed but do not replace execution.

### Reproducible live manual plan

1. Create ignored `.env.local` values for `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CONVEX_DEPLOYMENT`, and `NEXT_PUBLIC_CONVEX_URL`; configure Clerk's Convex JWT template.
2. Run `npx convex env set CLERK_JWT_ISSUER_DOMAIN <actual development issuer>`, then keep `npx convex dev` running and start `npm run dev` in another terminal.
3. At desktop width and approximately 390 px mobile width, open `/`. Verify `LendLoop`, the tagline, exact sign-in label, and public rows containing only name/category. Inspect the public query response for excluded owner/profile/description/condition/loan fields.
4. Sign in with fictional user A. Create, edit, and delete a four-field listing; verify All tools, category filtering, My listings, My requests, Incoming requests, and Notifications layout.
5. Sign in with fictional user B. Reject own-tool, malformed/past/reversed dates, and overlapping ranges; create a valid future request. Specifically repeat QA-3-01 with a tool occupied today but free for the requested future range.
6. As user A, approve one pending request, decline another, return an approved loan, and attempt repeated/invalid transitions. Verify My requests and Incoming requests stay isolated.
7. Promote only a fictional admin profile through the documented Convex dashboard maintenance step. Verify normal-user direct admin calls reject; verify admin can remove any listing, view all loans, and mark a lender Trusted, but cannot edit another listing or transition another lender's loan.
8. Insert only fictional notification fixtures through a controlled development backend or wait for Phase 4 automation. Verify each account sees only its own notification. Do not claim workflow execution in Phase 3.
9. Capture desktop/mobile screenshots and browser network traces for the public page, user CRUD/request, owner approve/return, admin powers/denials, and recipient isolation.

## Requirements coverage

| Acceptance area | Status | Evidence / limitation |
|---|---|---|
| S-01 Next.js App Router | PASS | Production build compiled all required routes |
| S-02 strict TypeScript | PASS | `npm run typecheck` exit 0; strict configuration inspected |
| S-03 Clerk sign-in boundary | BLOCKED | Clerk route/component and protected proxy inspected; live provider session unavailable |
| S-04 Convex backend | PASS | 19 committed tests, 4 independent checks, anonymous push/codegen |
| PUB-01/02 brand and tagline | PARTIAL | Exact source assertions pass; browser rendering blocked |
| PUB-03/04/05 Convex public feed/minimal projection | PASS (backend) / BLOCKED (browser) | Exact two-field projection test passes; no live network trace |
| PUB-06 exact Clerk entry | PARTIAL | Exact label and Clerk component asserted; redirect trace blocked |
| APP-01/02/03 listing CRUD and ownership | PASS (backend) / BLOCKED (browser) | Behavior tests pass; live forms unavailable |
| APP-04 / AC-LOAN-01 valid date-range request | **ISSUES** | Backend validation passes; QA-3-01 blocks a valid future-range UI path |
| APP-05/06/07 approve, decline, return | PASS (backend) / BLOCKED (browser) | Owner/non-owner and state tests pass; live UI unavailable |
| APP-08 availability | PASS (backend) / BLOCKED (browser) | Current/future/overdue behavior tested; visual path unavailable |
| APP-09 category filter | PARTIAL | State/filter source inspected; browser interaction blocked |
| APP-10/11/12 separate My views | PASS (backend) / BLOCKED (browser) | Scoped queries tested and routes compile; visual path unavailable |
| APP-13 responsive basic usability | BLOCKED | Responsive CSS breakpoint exists; no browser/viewport execution |
| AUTH-01 exactly user/admin | PASS | Schema validator and profile tests |
| AUTH-02/03 owner/participant restrictions | PASS | Committed and independent direct-call denials |
| AUTH-04/05/06 exact admin powers | PASS (backend) / BLOCKED (browser) | Server behavior passes; live admin page unavailable |
| AUTH-07 no admin edit/transition override | PASS | Direct admin denial tests pass |
| AUTH-08/09/12 query/mutation authorization and UI bypass | PASS for Phase 3 exports | Source inventory and direct adversarial calls |
| AUTH-13 safe profile initialization | PASS (backend) / BLOCKED (browser shell trace) | Defaults/retry/concurrency/forgery tests pass; live Clerk shell unavailable |
| STATE-01 server-owned lifecycle/availability | PASS | Projection, soft-delete, and forged-field tests |
| STATE-02 controlled transitions | PASS | Valid/invalid/repeated transition matrix tests |
| STATE-03 date/conflict validation | PASS | Malformed, impossible, past, reversed, inclusive overlap, approval recheck, overdue tests |
| Notifications recipient isolation | PASS (query behavior) / BLOCKED (browser) | Independent exact-recipient fixture test; Phase 4 persistence absent by design |
| Phase 3 quality commands | PASS | Install, lint, strict typecheck, 19 tests, build, audit, Convex consistency |
| Live documented startup | BLOCKED | Dev server starts; HTTP 500 until valid Clerk keys and Clerk/Convex integration are supplied |
| Phase 4 automation requirements | NOT TESTED | Not implemented at these commits and outside Phase 3 |

## Retest required

After QA-3-01 is fixed, repeat the temporary current-loan/future-range check and run `npm ci`, lint, strict typecheck, all tests, build, audit, and anonymous Convex consistency. With valid development Clerk/Convex prerequisites, execute the full manual browser plan and attach genuine screenshots or traces before changing browser-dependent rows to PASS.

## Focused retest — QA-3-01

- Date: 2026-12-10 UTC
- Fix commits: `e5b5c62` and handoff `a9b0681`
- Executable Phase 3 code gate: **PASS**
- Live Clerk/browser status: **BLOCKED** by external prerequisites

This section is append-only retest evidence. The original result and finding above remain unchanged as the historical result for commits `218b8b1`, `1f13243`, and `0290112`; the focused disposition below supersedes QA-3-01 for the tested fix commits only.

### Finding disposition

**QA-3-01: CLOSED for the executable code gate.** `app/dashboard/page.tsx` now calls `showRequestForm(tool)`, whose policy shows the request form for every non-owned active catalog tool regardless of current availability. Convex remains authoritative for the submitted `toolId`, `startDate`, and `endDate`.

Independent temporary behavior tests proved all four visibility combinations: non-owned available and unavailable tools show the form; owned available and unavailable tools hide it. A second temporary test created an approved loan active today, confirmed the catalog reported `available: false`, confirmed an inclusive overlapping request returned `DATE_CONFLICT`, and confirmed a request beginning the day after the loan ended succeeded. Both temporary tests passed and the temporary file was removed.

Request wiring was independently inspected: the page imports and invokes the visibility policy, renders `RequestForm` with the catalog tool, binds required bounded date inputs, submits exactly `{ toolId: tool.toolId, startDate, endDate }` through `api.loans.request`, and retains the “Request to borrow” action. Responsive source checks confirmed the auto-fit 15 rem grid, 760 px breakpoint, and stacked mobile navigation. These are source constraints, not a live viewport claim.

### Focused command evidence

| Check | Result |
|---|---|
| Exact identity | PASS; HEAD `a9b0681796847298052ae972ee9c92d27cac583f`, with `e5b5c62` and `a9b0681` ancestry checks exit 0 |
| `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS, exit 0 |
| `npm test` | PASS, exit 0; 2 files, 20/20 tests |
| Retained regression | PASS; focused Vitest run, 1 passed and 8 skipped |
| Independent temporary QA-3-01 suite | PASS; 2/2 tests, then removed |
| Focused request/responsive source checks | PASS; 11/11 assertions |
| `npm run build` | PASS, exit 0; all nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Anonymous Convex push/codegen | PASS; disposable init, placeholder backend issuer, and `dev --once` all exit 0; all nine indexes added |
| Generated consistency | PASS; all five generated SHA-256 values were unchanged |
| Secret scans | PASS; zero tracked and all-history real-key-pattern matches |
| Residue checks | PASS; no `.env`, `.env.local`, `.convex`, `CLAUDE.md`, or SQLite residue after cleanup |
| Diff/scope checks | PASS; fix diff has no whitespace error, no Convex/dependency changes, original QA report was unchanged before this retest, and no temporary test remains |

### Focused coverage update

| Path | Retest status | Evidence |
|---|---|---|
| Retained TDD visibility regression | PASS | Committed focused test passes |
| Unavailable today, future nonconflicting request | PASS | Independent catalog plus mutation test |
| Inclusive overlap rejection | PASS | Independent request returned `DATE_CONFLICT` |
| Own-tool form hiding | PASS | Independent available/unavailable ownership matrix |
| Request form and mutation wiring | PASS | 8 focused source assertions plus successful typecheck/build |
| Responsive source constraints | PASS | Grid, breakpoint, and mobile navigation assertions |
| Full Phase 3 automated regression | PASS | 20/20 committed tests; lint, typecheck, build, audit all pass |
| Anonymous Convex consistency | PASS | Push succeeded; generated files byte-identical |
| Live Clerk sign-in and browser rendering | **BLOCKED** | All Clerk/Convex provider variables remain missing; Playwright, Puppeteer, Chromium, and Chrome remain unavailable |
| Live desktop/mobile usability and screenshots | **BLOCKED** | No valid provider-backed browser runtime; no screenshot or browser PASS claimed |

No new executable defect was found in the focused retest. The full manual browser plan above remains required when valid development Clerk/Convex credentials and a browser runtime are supplied.

## Phase 4 independent automation QA

- Date: 2026-12-10 UTC
- Exact tested head: `bdee29df00de1b63b4878aa52a465d34dab652f8`
- PM-reapproved contract SHA-256: `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6`
- Phase 4 verdict: **ISSUES**
- Live Clerk/browser status: **BLOCKED** by the unchanged external prerequisites
- Live hosted Convex-to-n8n status: **NOT RUN**; Docker execution used the documented test-only mock Convex boundary

QA independently read the revised contract, acceptance checklist, master requirements, Convex automation boundary, both exported workflows, and the harness source. Reviewer and Builder summaries were not used as substitutes for execution.

### Phase 4 command evidence

| Check | Result |
|---|---|
| Exact identity and contract | PASS; HEAD equals `bdee29d`; contract file hash exactly matches PM reapproval |
| `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS, exit 0 |
| `npm test` | PASS, exit 0; 3 files, 33/33 tests |
| `npm run build` | PASS, exit 0; nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Workflow JSON parse | PASS; borrow export has 4 nodes and daily export has 9 nodes |
| `node n8n/tests/static-check.mjs` | PASS, exit 0 |
| Independent OpenSSL fixed vector | PASS; exact 117 bytes, approved SHA-256, and approved HMAC header |
| `bash n8n/tests/version-check.sh` | PASS; n8n `3.5.6`, pinned digest `sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03`, and raw-body/source seams |
| `node n8n/tests/freshness-boundary.mjs` | PASS; actual exported verifier accepted receiver-observed past/future 300 seconds and rejected past/future 301 seconds with zero rejected effects |
| Focused Convex tests | PASS; 4 focused tests covering rejection, Content-Encoding, borrow idempotency, and reminder duplicate-first behavior |
| Flake repetition | PASS; broad Convex rejection 25/25, Content-Encoding/idempotency group 25/25, exported-node freshness 25/25 |
| Actual exported status paths | PASS; pending, approved, declined, and returned each produced the exact derived borrow write-back |
| Actual exported multi-loan path | PASS; two loans produced two minimal reminder write-backs with recipient/display fields discarded |
| `docker compose config --quiet` | PASS with placeholders |
| `bash n8n/tests/run-docker-integration.sh` | PASS, exit 0; new isolated volume, two imports, two publishes, positive/duplicate/retry/terminal/rejection paths, and resource cleanup |
| Tracked/history secret patterns | PASS; zero high-confidence matches |
| Workflow credential/export scan | PASS; no credential object, concrete Convex URL, concrete signature, or serialized secret in either export |
| Runtime secret scan across all generated evidence | **FAIL**; see QA-4-01 |
| Final QA cleanup | PASS after QA intervention; zero test containers, volumes, networks, listeners, env files, SQLite files, or temporary harness evidence remained |

### Executed integration behavior

The fresh-volume Docker run imported and published both exact workflow exports under n8n `3.5.6`. The run used random ephemeral values and a test-only mock Convex HTTP server.

- Borrow positive and identical duplicate webhook calls returned HTTP 200 and left one stable effect: `borrow-notification:borrow-event:loan-fixture-1:pending`.
- A retry-success borrow write-back made exactly three same-ID attempts and one effect.
- A terminal borrow write-back made exactly three same-ID attempts, returned HTTP 500, and made no effect.
- Bad signature, unsigned, safely stale (`-3600` sender seconds), safely future (`+3600` sender seconds), malformed JSON, wrong type, extra payload field, wrong path, query string, and non-exact content type all returned non-2xx and made no write-back effect.
- The daily success execution retried the scan once and the reminder twice before success. The duplicate execution added no effect. The terminal reminder execution exited 1 after exactly three same-ID attempts.
- The daily stable effect was `overdue-reminder:loan-overdue-1:2026-12-10`.
- SQLite execution status contained two daily successes and one daily error. The n8n service log contained the terminal failure and webhook failure markers.
- All 19 mock-boundary requests reported valid signatures. QA independently matched every captured raw byte file to its recorded byte length and SHA-256; retry groups retained stable IDs and exact request bodies within each retry sequence.
- Convex tests independently proved server-derived recipients/content, minimal overdue projection, validly signed alternate-ID rejection, concurrent/repeated deduplication, invalid-first no reservation, and duplicate-first success after later state changes.

The controlled exported-node test, not the Docker network timing, is the exact ±300/301 evidence. Docker timestamps are truthfully labeled sender offsets and prove only safely beyond-window rejection.

### Evidence identities

The disposable QA-run detail was inspected and then removed because it contained the issue below. Its pre-cleanup identities were:

| Artifact | SHA-256 |
|---|---|
| QA integration summary | `c52da85fe554a2a912141ac914b651059ff3a3e04dab0928746eb1577a26f564` |
| QA borrow summary | `645eb4f717fa64b9e6e5c94a2acc44634643ac633d783ad36de546d5a7edffe7` |
| QA mock state | `e74351dfe8ecda1f0d7bc0cfcbb1c11e3e7cd42557b676dcae068c8780fad29b` |
| QA deterministic freshness summary | `aa9e7216b1aa6d952b27c4123489dd5b60a0501ea703da1d203ff33d6b4cc78c` |
| QA execution-status CSV | `978ff1abc39e7ea22ab902599546d96de816f5f07963580cc25377e99c920c87` |
| QA n8n log | `5b110af4789f09ce4d2d11aa8d9cccf798f8c8c9a2528a73e3f05f1a8ab13720` |
| Borrow workflow export | `fa99e4ec1788d280a12bd35ec9d6ec36357a8d64cf33adcafaa8e9c71928af8f` |
| Daily workflow export | `0f424504ed3af1c0fcc77472cf8a1a37d90ec05bde889e9cf0b8dd73a9e198b0` |

### Finding QA-4-01 — Medium — Docker harness persists its runtime secret and signatures in evidence files

**Requirements:** master brief secret boundary; `SEC-09`; the requested no-secret-in-exports/logs/evidence gate; truthful cleanup.

**Location:** `n8n/tests/run-docker-integration.sh` captures `n8n execute --rawOutput` directly into `.tmp/n8n-integration/daily-success.json`, `daily-duplicate.json`, and `daily-terminal.json`. The harness cleanup removes Docker resources and the mock listener but does not remove or redact those files or `.tmp/n8n-integration.env`.

**Reproduction:**

1. Run `bash n8n/tests/run-docker-integration.sh`.
2. Read the generated `AUTOMATION_SHARED_SECRET` from `.tmp/n8n-integration.env` without printing it.
3. Search the three generated daily JSON files for that exact value and for `v1=<64 lowercase hex>`.
4. Inspect the files' `_automationSecret` fields or count matches without displaying values.

**Expected:** Runtime secrets remain only in the ignored env boundary. Generated logs and evidence contain neither the secret nor signatures, and cleanup removes secret-bearing temporary runtime files.

**Actual:** Each daily JSON persisted the generated runtime secret twice. `daily-success.json` and `daily-duplicate.json` each persisted two signatures; `daily-terminal.json` persisted five. All three contain `_automationSecret` keys. The command still exited 0 and printed `cleanup=PASS` because its scan is limited to n8n service logs and SQLite execution data.

The workflow exports, committed sanitized evidence, n8n service log, and SQLite execution data were clean. The exposed value was random, test-only, ignored by Git, and unusable after the mock listener stopped; no tracked or history secret was found. QA manually deleted the detail directory and env file after recording counts and hashes. This limits impact but does not satisfy the evidence boundary.

**Smallest acceptable fix:** Do not write raw CLI execution output containing `_automationSecret` or signatures, or immediately transform it into a narrow redacted status artifact. Extend the harness secret/signature scan to all generated evidence files, remove the generated env and sensitive details in the cleanup trap, and make the cleanup assertion fail if any secret-bearing artifact remains. Re-run the exact fresh-volume gate and independently recheck the entire generated tree.

### Phase 4 requirements coverage

| Area | Status | Evidence / limitation |
|---|---|---|
| N8N-B-01 / N8N-D-01 parse and fresh import | PASS | Both exact JSON files parsed; fresh volume imported and published both |
| N8N-B-02 creation and status-change path | PASS | Convex source-event tests plus actual exported pending/approved/declined/returned node execution |
| N8N-B-03 Convex signed webhook call | PASS in executable contract tests / NOT RUN live | Convex exact outbound test and imported webhook path align; no hosted Convex-to-real-n8n call |
| N8N-B-04 relevant-user mock notification | PASS | Workflow write-back plus Convex server-derived lender/borrower tests |
| N8N-B-05 minimal notification fields | PASS | Exact source/output key assertions and raw captures |
| N8N-D-02 UTC daily schedule | PASS | Imported Schedule Trigger is `0 0 * * *`, timezone UTC |
| N8N-D-03 overdue endpoint and projection | PASS | Signed Convex test excludes future/returned loans; exact four-field response contract |
| N8N-D-04 each borrower reminder path | PASS | Actual exported two-loan mapping plus Docker effect path; Convex derives recipient |
| N8N-D-05 reminder write-back | PASS | Positive, duplicate, retry, and terminal Docker executions |
| SEC-01 through SEC-08 signing/freshness | PASS | Fixed vector, exact raw bytes, actual exported-node boundaries, negative/no-effect cases |
| SEC-09 runtime secret boundary | **ISSUES** | QA-4-01; exports/committed artifacts clean, disposable detailed evidence not clean |
| SEC-10 no secret in workflow exports | PASS | Independent export scan |
| REL-01 / REL-02 idempotency | PASS | Repeated/concurrent Convex tests and Docker duplicate effects |
| REL-03 bounded retries | PASS | Exactly three attempts on retry-success/terminal paths as configured |
| REL-04 visible failures | PASS | HTTP/CLI failures, SQLite error row, and service-log markers |
| Docker resource cleanup | PASS | Zero isolated containers, volumes, networks, and listeners |
| Sensitive temporary-file cleanup | **ISSUES** | Harness left secret-bearing JSON/env files; QA removed them manually |
| Live Clerk/browser acceptance | **BLOCKED** | Required provider variables and browser prerequisites remain unavailable; no browser PASS claimed |
| Live hosted Convex/n8n integration | NOT RUN | Evidence truthfully targets a mock Convex boundary; no production/live claim made |

No other material workflow/contract mismatch or repeated-test flake was found. Phase 4 cannot receive QA PASS until QA-4-01 is fixed and the fresh-volume harness is rerun with a clean all-evidence secret/signature scan.

## Focused retest — QA-4-01

- Date: 2026-12-10 UTC
- Exact tested head: `25956769b76d03b8221c104ef2566538ee0ee3b0`
- Requested commits: `cbfb647968c898f892d45f8f25d031a48535f952`, `3c0419b418d1b86a1bc452bce290c150d1e239f4`, and `25956769b76d03b8221c104ef2566538ee0ee3b0`
- Focused verdict: **PASS**
- Phase 4 automation QA gate: **PASS**
- Live Clerk/browser status: **BLOCKED** by the unchanged provider and browser prerequisites
- Hosted Convex-to-n8n status: **NOT RUN**; all Docker execution below used `n8n/tests/mock-convex.mjs`

This section is append-only retest evidence. The original Phase 4 **ISSUES** section above remains the historical result for `bdee29d`; its complete pre-retest content matched commit `ba55cfc` at SHA-256 `d2a12420a27705e1c4c7ffc04ce19c272b56430c9b801ced02cbc84652e4c23e` before this section was appended.

### Finding disposition

**QA-4-01: CLOSED.** Both workflow exports now keep the runtime secret local to each signing Code node. The borrow export has three nodes and the daily export has seven; neither contains a Set node, `_automationSecret`, an input-sourced secret, a credential object, or a concrete Convex URL. All three signing nodes read `$env.AUTOMATION_SHARED_SECRET` locally and return only `body` plus the three required downstream headers. The HTTP nodes consume exactly those fields and retain bounded three-attempt, stop-on-error behavior.

The Docker harness now captures raw CLI output only under a randomized transient directory, reduces it to exit/status, deletes it before assertions, and retains only three narrow status JSON files. It scans generated files for both active random secrets and `v1=<64 lowercase hex>` signatures, then removes the env file and transient directory in its EXIT trap.

### Command evidence

| Check | Result |
|---|---|
| Exact identity and preservation | PASS; all three requested commits are direct ancestors of HEAD; branch `agent/qa`; worktree initially clean; contract SHA-256 remains `23ecae62db9fc5c57ae656cfed7aa02816a13107c06c45d8a063014710c55ca6` |
| Independent export inspection | PASS; workflow SHA-256 values `677689b44bcd09ca14c78237f889f03418196422d3aef8416b407c7b495429bd` and `9611f3680ea17d199798683532eb55b159c83dc2bcd018ae1e7619664d565256`; 0 Set nodes, 0 `_automationSecret` fields, 0 credential keys, and 3/3 local environment signers |
| `npm ci` | PASS, exit 0; 513 packages installed, 514 audited, 0 vulnerabilities |
| `npm run lint` / `npm run typecheck` | PASS, exit 0 for both |
| Focused automation suite | PASS; `npm test -- tests/automation.test.ts`, 13/13 tests |
| Full suite | PASS; `npm test`, 3 files and 33/33 tests |
| `npm run build` | PASS; all nine App Router routes and Clerk proxy compiled |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| `node n8n/tests/static-check.mjs` | PASS; direct local environment signing, narrow body/header output, exact HTTP wiring, retries, and contract checks |
| `bash n8n/tests/version-check.sh` | PASS; n8n `3.5.6`, pinned digest `sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03`, raw-body seam, and task-runner environment access |
| `node n8n/tests/freshness-boundary.mjs` | PASS; actual exported source SHA-256 `c82a9e7bfb35d194e7c75045d2fb3d5d072f51c6b7d15dc236c1867b276eda80`; receiver-observed past/future 300 accepted and 301 rejected with zero rejected effects |
| Independent OpenSSL fixed vector | PASS after correcting a QA-only output-field parser; 117 bytes, SHA-256 `e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de`, signature `v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd` |
| Exact fresh-volume Docker harness | PASS, exit 0; fresh isolated volume, two imports, two publishes, complete positive/duplicate/retry/terminal/negative paths, and automatic cleanup |
| Controlled-failure cleanup | PASS; a QA PATH shim forced `sqlite3` to exit 42 after Docker execution; the harness preserved exit 42 and removed all transient secrets and isolated resources |
| Final secret/resource residue | PASS; zero high-confidence tracked-secret matches and zero test env files, transient directories, containers, volumes, networks, or port-39001 listeners |

### Fresh-volume behavior and visible failures

The independently observed success run reproduced all required functional paths:

- Daily success retried the scan once and the first reminder twice, then persisted one stable reminder effect. The duplicate run exited 0 without another effect. The terminal run exited 1 with status `error` after three reminder attempts.
- SQLite contained two daily `success` executions and one daily `error` execution, with zero non-empty `execution_data` payload rows. The n8n service log retained both expected terminal-failure markers without retaining a signature or secret.
- Borrow positive and duplicate calls returned 200. Retry-success returned 200 after three stable-ID attempts. Terminal failure returned 500 after three attempts and no effect.
- Bad signature, unsigned, past/future beyond-window, malformed JSON, bad type, extra payload field, wrong path, query string, and non-exact content type returned the expected non-2xx statuses and produced zero unintended effects.
- The mock boundary recorded 19 signed outbound requests: four scan, seven reminder, and eight borrow write-back attempts. It retained exactly two borrow effects and one reminder effect.
- Exact ±300/301 behavior remains the controlled actual-exported-node result; Docker past/future cases remain honestly limited to sender offsets of -3600/+3600 seconds.

### Generated-artifact and cleanup evidence

QA observed the active random automation secret and encryption key only long enough to scan by exact value after successful cleanup; neither value was printed or retained. The successful run left 61 detailed ignored files. Together with seven committed evidence files, QA independently scanned 68 retained files: exact automation-secret matches 0, exact encryption-key matches 0, signature-pattern files 0, legacy/raw CLI files 0, env files 0, and transient directories 0. The harness's own pre-log scan counted 67 files because `generated-artifact-scan.log` is created by the final scan message itself. The largest detailed artifact was the 3,207,168-byte SQLite database; it contained no saved execution payload.

The three retained daily status files were limited to exit code, `success`/`error`, and `rawCliOutputRetained: false`. Five committed raw captures were limited to 11–289 body bytes and matched every byte count and SHA-256 recorded in the sanitized summary.

For the controlled-failure run, QA injected only an external `sqlite3` exit-42 shim, without changing repository code. After the trap, all 49 retained failure-detail files plus the seven committed evidence files were scanned: exact active secret 0, exact active encryption key 0, generated signature pattern 0, raw CLI files 0, env files 0, transient directories 0, isolated containers 0, volumes 0, networks 0, and listeners 0. QA then removed the ignored failure detail.

Temporary success evidence identities before the controlled-failure cleanup were:

| Artifact | SHA-256 |
|---|---|
| Detailed generated tree | `b1ae86b000341b58e5e805d5b332c322b7eca126854324b5cf2a624091dca36a` |
| Integration summary | `6d7c0be687a127706b844eef8422fc1cd523bd6615f7e22d7f265b69d6128159` |
| Borrow summary | `fc8e2a66e6b45dc0ba3cd1f90854f2bf492e366be1707f00d6e8b9cd2de636e8` |
| Mock state | `7ee22d108fcec2d372569b2198f4aee52357bec8dc6ca7cb722b5604411bc6c0` |
| Execution-status CSV | `978ff1abc39e7ea22ab902599546d96de816f5f07963580cc25377e99c920c87` |
| n8n service log | `f1a9a536d1b7b45896199be99af3b2789f87b7341424ca2f4eb257f262ed8726` |

Committed sanitized evidence was independently parsed and checked. `n8n/evidence/phase4-integration-summary.json` has SHA-256 `fcb74936d47a7507ec9c2bf7878ebf9d4cbbd9c65aaeb21a18bf916396061642`; `n8n/evidence/freshness-boundary-summary.json` has SHA-256 `c840a10a25f17dca5adb63187c48db4ad78e3d91fd48b4368af2695bc48a94af`. All five raw-capture hashes match that summary, and the full committed evidence-tree identity is `0a32bea9b985d7cd6cf3ba18fda0f84a0024774b4098158a3dab745482c187e6`.

### Focused coverage update

| Area | Retest status | Evidence |
|---|---|---|
| Workflow item-data secret boundary | PASS | No Set nodes or secret fields; 3/3 signers use local environment state and narrow output |
| Raw CLI retention | PASS | No raw or legacy daily execution artifact; only narrow status JSON remains |
| Runtime secret/signature scan | PASS | Exact active secret/key and signature-pattern scans across every retained success and controlled-failure artifact found zero files |
| Visible terminal failures | PASS | Daily exit/status, SQLite error row, borrow HTTP 500, and service-log markers remain visible |
| Success cleanup | PASS | Env/transient files and all isolated Docker/listener resources automatically reached zero |
| Controlled-failure cleanup | PASS | Injected exit 42 preserved while every sensitive/runtime residue count reached zero |
| Functional Phase 4 paths | PASS | Full positive, duplicate, retry, terminal, negative, idempotency, and exact freshness paths passed |
| Live Clerk/browser acceptance | **BLOCKED** | Valid provider-backed environment and browser runtime remain unavailable; no live claim is made |
| Hosted Convex-to-real-n8n | NOT RUN | Docker used the explicit test-only mock Convex boundary |

### Observation QA-4-02 — Low — stale README body-field name

**Location:** `n8n/README.md`, Raw-body behavior section.

**Reproduction:** Compare the documented HTTP Request expression `{{ $json.rawBody }}` with both corrected workflow exports, which use `={{ $json.body }}`, and the passing static assertion for that exact expression.

**Expected:** The n8n runbook names the field used by the importable exports.

**Actual:** The runbook retains the pre-remediation `rawBody` field name. Runtime behavior and importability are unaffected because the exports are correct. This is non-gating for the Phase 4 automation acceptance scope, but the n8n owner should correct it before final handover.

No material defect remains in the focused acceptance scope. QA-4-01 is closed and the executable Phase 4 automation gate passes. This does not change the separately blocked live Clerk/browser rows or convert the mock Docker boundary into hosted Convex evidence.
