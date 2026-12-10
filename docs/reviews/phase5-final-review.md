# Phase 5 final independent review

## Verdict

**ISSUES**

Reviewed exact `main` / `origin/main` commit:

```text
8ac5fc1b705e9789e24f835f4cb2b4c385049294
```

The application authorization, public projection, loan state model, signed automation behavior, idempotency, workflow imports/execution, generated Convex artifacts, and secret cleanup passed independent review. Two material boundary/delivery issues prevent Phase 5 PASS:

1. the public Convex automation routes read an unbounded body before validating required signing headers or freshness; and
2. the README's first-run Convex sequence copies a fake deployment selection before asking Convex to select or create one, and the documented sequence fails in a clean checkout.

Live Clerk/browser acceptance remains externally **BLOCKED**, and hosted Convex-to-real-n8n remains **NOT RUN**. Those are explicit evidence limits, not passes and not the two product findings below. Missing production/process reports are Phase 6 handover work, not hidden Phase 5 runtime defects.

## Findings

### MEDIUM: unsigned Convex HTTP requests are fully buffered before header/freshness validation, with no application body limit

**Files:** `convex/automation.ts:479-510`, especially `request.arrayBuffer()` at line 497; `convex/automationSigning.ts:91-122`; `docs/architecture.md:244-255`.

`verifiedEnvelope` checks method/path/query/content type and `Content-Encoding`, then immediately reads the entire request with `request.arrayBuffer()`. Only afterward does `verifyRawBodySignature` reject missing or malformed headers and stale timestamps. There is no body-size limit on any of the three public `.convex.site` routes.

Independent reproduction used a temporary reviewer test, removed after execution:

```text
POST /automation/overdue-loans
Content-Type: application/json
(no signing headers)
body: 5 MiB
```

The route accepted the full body into the handler and then returned HTTP 401 `{ "code": "INVALID_HEADERS" }`. The focused test passed, proving this behavior rather than a hypothetical source-only concern.

This order contradicts the architecture's fixed verification order, which requires strict headers and timestamp freshness before body hashing. It is also weaker than the n8n verifier, which validates headers/freshness first and enforces a 65,536-byte raw-body ceiling. No authorization bypass or side effect was found, so severity is MEDIUM rather than HIGH; the risk is avoidable unauthenticated memory/hash work and inconsistent trust-boundary enforcement.

**Violated requirement:** master-brief strict untrusted-boundary validation; architecture fixed verification order; mutually consistent signed HTTP boundaries.

**Smallest fix:** prevalidate the three header grammars and freshness before consuming the body, then read through an explicit bounded path and reject empty or over-limit bodies before hashing/parsing. Use one documented limit in Convex, n8n, contract, and tests. Add behavior tests proving malformed/missing/stale requests do not invoke body consumption where the test boundary permits, and that an oversized signed or unsigned body returns non-2xx with no effects.

### MEDIUM: the documented clean-checkout Convex setup is poisoned by copied deployment placeholders

**Files:** `README.md:7-24`; `.env.example:6-8`.

The README says:

```bash
cp .env.example .env.local
npx convex init
```

The copied file already contains `CONVEX_DEPLOYMENT=dev:replace-me` and `NEXT_PUBLIC_CONVEX_URL=https://replace-me.convex.cloud`. Convex therefore treats the fake deployment as an existing selection instead of selecting or creating one as the README claims.

Independent clean-archive reproduction at exact `main`:

```bash
git archive HEAD | tar -x -C <temporary-clean-directory>
cp .env.example .env.local
CONVEX_AGENT_MODE=anonymous npx convex init
```

Result: exit 1.

```text
Tip: You can try out Convex without creating an account by clearing the CONVEX_DEPLOYMENT environment variable (often in .env.local).
✖ Cannot prompt for input in non-interactive terminals.
```

A separate clean archive without the copied fake selection successfully initialized an anonymous local Convex deployment, set the backend Clerk issuer, pushed all functions, created all nine indexes, and reproduced every tracked `convex/_generated/**` file byte-for-byte. This isolates the failure to the documented environment order rather than the application or Convex source.

**Violated requirement:** README local setup; clean-clone usability; Phase 6 handover gate that a new reviewer can follow without the agent transcript.

**Smallest fix:** make Convex initialize before fake deployment values can be loaded, and tell the user to merge Clerk values without overwriting Convex-generated `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL`. Alternatively leave those two example values empty and document that Convex populates them. Re-run the exact steps in a clean checkout, both with a normal development account path and the documented local/anonymous path if both are retained.

## Full code and security assessment

### Authorization inventory

All browser-callable sensitive Convex functions resolve identity and role server-side:

- `profiles.ensureCurrent` derives the Clerk subject and accepts no authoritative fields.
- `profiles.current`, every authenticated tools/loans/notifications query, and every browser mutation call `requireProfile` or `requireAdmin`.
- Tool ownership, loan owner/borrower references, availability, trusted status, and transitions come from stored server data.
- Admin powers are limited to remove-any, all-loans read, and one-way trusted-lender marking. Admin does not gain edit-any or transition-any authority.
- Automation queries, mutations, and actions are internal. The three HTTP actions have no Clerk fallback and require the signed envelope.

No forged owner, borrower, profile, role, status, availability, recipient, notification kind, reminder outcome, or event-ID bypass was found.

### Public and authenticated data boundaries

- `tools.publicAvailable` constructs `{ name, category }` objects directly and exposes no ID, owner/profile reference, Clerk subject, condition, description, lifecycle, trusted flag, or loan data.
- Authenticated catalog rows expose `isOwner` and `trustedLender` booleans instead of another user's identity.
- My requests and Incoming requests omit participant profile IDs.
- Notifications are queried by the current profile and projected narrowly.
- Overdue automation output contains only loan ID, recipient profile ID, tool name, and end date.
- The admin all-loans query includes internal profile IDs allowed by the approved admin contract but no Clerk subject or contact data.

No material data leakage was found.

### State, dates, and conflicts

The server enforces strict UTC calendar dates, no past request start, end on/after start, inclusive overlap, approval-time conflict recheck, current/future availability, and indefinite blocking by overdue unreturned loans. Pending requests do not reserve a tool. Only pending requests can be approved/declined; only approved loans can be returned; declined/returned are terminal.

Soft deletion blocks catalog visibility, new requests, and approval while preserving decline, return, history, and reminders. A temporary independent adversarial test confirmed that an approved loan remained returnable after deletion and a separate deleted-tool overdue loan still produced one authoritative reminder; public tools remained empty. The test was removed after execution.

No material state/date/conflict defect was found.

### Automation and workflows

The revised contract hash, fixed HMAC vector, constant-time digest comparison, exact raw-byte signatures, strict schemas, exact event-ID derivation, duplicate-first write-backs, invalid-first no reservation, atomic notification/activity insertion, server-derived recipients, bounded retries, and visible terminal failures remain consistent.

A fresh final-main Docker run independently:

- imported and published both workflows in a fresh n8n 3.5.6 volume;
- executed daily success, duplicate, retry, and terminal paths;
- executed borrow positive, duplicate, retry, terminal, and rejection paths;
- recorded 19 validly signed mock-boundary requests: four scan, seven reminder, and eight borrow write-back attempts;
- retained exactly two borrow effects and one reminder effect;
- produced zero write-backs for the honestly labeled `-3600` and `+3600` freshness cases;
- recorded two daily success rows and one visible error row;
- retained no raw CLI output, generated signature, active env file, or sensitive transient directory;
- removed all isolated containers, volumes, networks, and mock listeners.

This evidence targets the documented test-only mock Convex boundary. It is not hosted Convex-to-real-n8n evidence.

### Generated artifacts and repository integrity

A disposable clean archive initialized local anonymous Convex, set the backend issuer, pushed all functions, and prepared all nine indexes. All five tracked generated files matched byte-for-byte after generation. The lockfile installed cleanly, strict typecheck and build passed, and the public GitHub `main` ref exactly matched local `main` and returned anonymous HTTP 200.

No generated-artifact drift, dependency drift, tracked secret, high-confidence secret in Git history, workflow credential object, concrete workflow signature, or residual test resource was found.

## Documentation and preserved history

The PRD, architecture, acceptance checklist, Phase 2 and Phase 4 Reviewer reports, append-only QA issues/retests, PM acceptance decisions, and audit trail retain earlier failures rather than rewriting them into passes. The current README correctly withholds live Clerk, hosted Convex-to-real-n8n, and production claims.

Two documentation-alignment items belong to Phase 6 cleanup after the findings above:

- `docs/production-notes.md` and `docs/agent-process.md` do not yet exist. They are explicit required deliverables, but the task board correctly marks Phase 6 handover PENDING.
- The acceptance checklist still has 45 PASS rows, one bounded executable PASS, 22 live-browser BLOCKED rows, 12 PLANNED rows, and one optional row. PM/Lead must update final delivery rows only after genuine evidence. In particular, no live-browser or hosted-end-to-end row may be promoted from source/static evidence.

The signed protocol's final no-`Content-Encoding` rule is approved in the hashed Developer contract and PM reapproval, while `docs/architecture.md` still describes the earlier verification order and the versioned Developer contract's top status remains “awaiting” approval. This is confusing but does not change runtime behavior or the approved hash; Phase 6 should make the final status/reference unambiguous without silently invalidating the approved contract identity.

## External limitations and pending handover

These are not reported as product passes:

- **BLOCKED: live Clerk/browser.** All Clerk/Convex provider values are absent, and no Playwright/Puppeteer/browser executable is installed. Public rendering, provider redirect/session, browser CRUD/borrowing/admin flows, network inspection, and responsive usability have no genuine live trace.
- **NOT RUN: hosted Convex-to-real-n8n.** Docker uses the explicit local mock Convex boundary.
- **PENDING: Phase 5 QA at final main.** The committed QA report contains Phase 3 and Phase 4 evidence/retests, not a final Phase 5 provider-backed run.
- **PENDING: Phase 6 handover.** Production notes, agent process report, final acceptance-state updates, and a corrected clone-to-run walkthrough remain Lead/PM work.
- **NOT AVAILABLE: `no-mistakes`.** No executable or repository configuration was found; it was not run and is not marked PASS.

## Requirement-gap matrix

| Requirement area | Final-review state | Exact evidence or remaining gap |
|---|---|---|
| Next.js App Router and strict TypeScript | PASS | Nine routes/proxy built; lint and strict typecheck passed. |
| Public brand/tagline/sign-in source | PASS source / BLOCKED live | `app/page.tsx`; real Clerk/browser trace unavailable. |
| Public Convex tool projection | PASS backend / BLOCKED browser network | Exact two-field behavior test and source review pass; no live browser/network capture. |
| Clerk authentication and dashboard initialization | PASS backend/source / BLOCKED live | Profile denial/default/retry/concurrency tests pass; provider-backed shell ordering/session trace absent. |
| Listing CRUD and owner isolation | PASS backend/source / BLOCKED live UI | Direct authorization tests pass; browser forms not executed. |
| Borrow dates, availability, conflicts, transitions | PASS backend/source / BLOCKED live UI | Full behavior suite plus independent soft-delete preservation probe pass. |
| Separate All/My/Incoming/Notifications views and category filter | PASS source/build / BLOCKED usability | Routes and typed wiring compile; no desktop/mobile interaction trace. |
| Exact admin powers and normal-user denials | PASS backend/source / BLOCKED live admin UI | Direct tests pass; provider-backed admin page not executed. |
| Server-side query/mutation/action authorization | PASS | Public export inventory, source inspection, and denial tests. |
| Automation HTTP authentication | **ISSUES** | HMAC correctness passes, but unsigned/stale requests are body-buffered before cheap verification and have no app size limit. |
| Borrow and overdue n8n workflows | PASS executable mock boundary | Fresh import/publish/execution at pinned n8n; hosted Convex-to-real-n8n NOT RUN. |
| Idempotency and retries | PASS | Concurrent/repeated tests and fresh Docker duplicate/retry/terminal evidence. |
| Secrets and generated evidence | PASS | Tracked/history/export scans and fresh all-artifact Docker scan; no residue. |
| Generated Convex artifacts | PASS | Disposable push; all five files byte-identical. |
| Docker Compose and n8n operations | PASS | Compose validation, pinned version/digest, fresh-volume execution, cleanup. |
| README local setup / clean clone | **ISSUES** | Exact documented copy-then-init sequence exits 1 because fake deployment selection is loaded. |
| README architecture/security/n8n verification | PARTIAL, Phase 6 | Core content is present; final protocol/status alignment and corrected setup walkthrough remain. |
| Production notes | PENDING Phase 6 | `docs/production-notes.md` missing; required before handover, not a runtime defect. |
| Agent process/skills report | PENDING Phase 6 | `docs/agent-process.md` missing; required factual audit synthesis. |
| QA report | PASS historical Phase 3/4 / PENDING Phase 5 | Preserved executable evidence; no final provider-backed Phase 5 run. |
| Public standalone GitHub repository | PASS | Anonymous HTTP 200; remote/local `main` both `8ac5fc1`. |
| Live Clerk/browser acceptance | BLOCKED external | Missing provider credentials and browser runtime; no pass claimed. |
| Hosted Convex-to-real-n8n | NOT RUN external | Explicit mock-only evidence. |
| `no-mistakes` | NOT AVAILABLE | No installed/configured command; not run. |

## Independent command evidence

| Check | Result |
|---|---|
| Exact local/main/origin identity | PASS; all `8ac5fc1b705e9789e24f835f4cb2b4c385049294` |
| Full-history `git diff --check` | PASS |
| `npm ci` | PASS; 513 installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 3 files, 33/33 tests |
| `npm run build` | PASS; nine routes and proxy |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| Temporary soft-delete/return/reminder adversarial test | PASS; 1/1, then removed |
| Temporary 5 MiB unsigned-route probe | PASS as reproduction; HTTP 401 only after unrestricted body read, then removed |
| Disposable Convex init/env/push/index preparation | PASS when fake deployment selection is absent |
| Generated-file comparison | PASS; 5/5 byte-identical |
| Documented copy-then-Convex-init clean archive | **FAIL, exit 1; Finding 2** |
| n8n static check | PASS |
| Exported-node exact freshness and committed comparison | PASS; byte-identical |
| Pinned n8n version/image/source check | PASS |
| Docker Compose validation | PASS |
| Exact fresh-volume Docker harness at final main | PASS; imports/publishes/execution/secrecy/cleanup |
| Committed workflow/evidence JSON and raw hashes | PASS; 5/5 raw captures, evidence-tree SHA-256 `0a32bea9b985d7cd6cf3ba18fda0f84a0024774b4098158a3dab745482c187e6` |
| Tracked/history/workflow secret scans | PASS; zero findings |
| Public GitHub visibility and default-main match | PASS; HTTP 200 and exact remote ref |
| Final containers/volumes/networks/listener/scratch | PASS; all zero |

## AI-slop scan

No material generic service layer, speculative provider abstraction, broad application `any`, swallowed required server error, placeholder TODO, fake live claim, or dead feature was found. The larger `automation.ts` module is cohesive around one contract, and tests predominantly assert observable authorization, storage, HTTP, and workflow behavior.

`showRequestForm` retaining an unused `available` property is a small regression-test seam, and some historical handoff prose is verbose, but neither creates a product defect. The two material quality problems are concrete boundary/setup failures captured as Findings 1 and 2, not stylistic speculation.

Ponytail review favored the smallest fixes above. `no-mistakes` is not installed/configured and was not run.

## Phase 5 gate recommendation

**DO NOT PASS PHASE 5 YET.** Return Finding 1 to the Developer and Finding 2 to the README/setup owner. Re-review the touched HTTP signing tests/contract/docs and independently execute the corrected clean-clone path. Keep live Clerk/browser rows BLOCKED and hosted Convex-to-real-n8n NOT RUN unless genuine external evidence becomes available. Phase 6 handover artifacts remain pending after these Phase 5 fixes.
